param([string]$Source)
$ErrorActionPreference = 'Stop'
if (!$Source) {
    Add-Type -AssemblyName System.Windows.Forms
    $dialog = New-Object System.Windows.Forms.OpenFileDialog
    $dialog.Title = 'Orijinal 4K videonu seçin'
    $dialog.Filter = 'Video|*.mp4;*.mov;*.mkv;*.m4v'
    if ($dialog.ShowDialog() -ne 'OK') { return }
    $Source = $dialog.FileName
}
try {
    $inputFile = Get-Item -LiteralPath $Source
    $encoder = (Get-Command ffmpeg.exe -CommandType Application -ErrorAction Stop).Source
    $probe = (Get-Command ffprobe.exe -CommandType Application -ErrorAction Stop).Source
    $meta = & $probe -v error -show_streams -show_format -of json $inputFile.FullName | Out-String | ConvertFrom-Json
    $video = $meta.streams | Where-Object { $_.codec_type -eq 'video' } | Select-Object -First 1
    if ($LASTEXITCODE -ne 0 -or !$video) { throw 'Videonu oxumaq mümkün olmadı.' }
    if ([double]$meta.format.duration -gt 600) { throw 'Maksimum müddət 10 dəqiqədir.' }
    if (!(($video.width -eq 3840 -and $video.height -eq 2160) -or ($video.width -eq 2160 -and $video.height -eq 3840))) {
        throw '3840×2160 və ya 2160×3840 ölçülü orijinal video seçin.'
    }
    if ($video.color_transfer -in @('smpte2084','arib-std-b67')) { throw 'Rənglərin qorunması üçün əvvəlcə HDR videonu SDR formatında ixrac edin.' }
    $out = Join-Path $inputFile.DirectoryName ($inputFile.BaseName + '-Web-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
    [void][System.IO.Directory]::CreateDirectory($out)
    $audio = @('-map','0:a:0','-af','apad','-shortest')
    $inputs = @('-i',$inputFile.FullName)
    if (!($meta.streams | Where-Object { $_.codec_type -eq 'audio' })) {
        $inputs += @('-f','lavfi','-i','anullsrc=r=48000:cl=stereo')
        $audio = @('-map','1:a:0','-shortest')
    }
    foreach ($level in @('HD','UHD')) {
        $size = 1920
        $rate = '8M'
        $peak = '11M'
        $buffer = '16M'
        if ($level -eq 'UHD') { $size = 3840; $rate = '22M'; $peak = '32M'; $buffer = '44M' }
        $filter = "fps=30,scale=${size}:${size}:force_original_aspect_ratio=decrease,setsar=1,format=yuv420p"
        $target = Join-Path $out ($level + '.mp4')
        Write-Host "Hazırlanır — $level"
        & $encoder -hide_banner -nostdin -loglevel error -stats -n @inputs -map 0:v:0 @audio -map_metadata -1 -map_chapters -1 -vf $filter -c:v libx264 -preset veryfast -profile:v high -b:v $rate -maxrate $peak -bufsize $buffer -g 60 -keyint_min 60 -sc_threshold 0 -c:a aac -ac 2 -ar 48000 -b:a 192k -movflags +frag_keyframe+delay_moov+default_base_moof $target
        if ($LASTEXITCODE -ne 0) { throw "$level hazırlana bilmədi. Diskdə boş yeri və FFmpeg versiyasını yoxlayın." }
    }
    Write-Host "Hazırdır. HD.mp4 və UHD.mp4 fayllarını Yandex Diskə yükləyin. Qovluq — $out"
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    Write-Host 'FFmpeg və FFprobe kompüterdə quraşdırılmalı və PATH daxilində olmalıdır.'
    if ($dialog) { [void](Read-Host 'Bağlamaq üçün Enter basın') }
    throw
}
if ($dialog) { [void](Read-Host 'Bağlamaq üçün Enter basın') }
