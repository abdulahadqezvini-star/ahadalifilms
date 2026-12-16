import { engagementUnavailable, publicEngagement } from '../lib/engagement.mjs';

export default async (request, context) => {
  try {
    return await publicEngagement(request, context);
  } catch {
    return engagementUnavailable();
  }
};

export const config = {
  rateLimit: { windowLimit: 35, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
