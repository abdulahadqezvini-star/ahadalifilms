// Workers fetch() rejects redirect:'error' and credentials. Keep the meaning of
// redirect:'error' (never follow, fail on any redirect) and drop credentials
// (a Worker has no cookie jar, so nothing is ever sent).
const native = globalThis.fetch.bind(globalThis);

globalThis.fetch = async (input, init) => {
  if (!init || (init.redirect !== 'error' && !('credentials' in init))) return native(input, init);
  const { credentials, ...options } = init;
  if (options.redirect !== 'error') return native(input, options);
  const response = await native(input, { ...options, redirect: 'manual' });
  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel();
    throw new TypeError('unexpected redirect');
  }
  return response;
};
