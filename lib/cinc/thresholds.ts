/**
 * How long since a node's last check-in before we call it "missing". Chef
 * clients running as a daemon converge every ~30 min; 12h is comfortably past
 * any normal interval (including hourly/cron schedules) without flagging a node
 * that simply slept through one run.
 */
export const MISSING_AFTER_MS = 12 * 60 * 60 * 1000;
