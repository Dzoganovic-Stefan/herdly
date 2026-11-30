// Expo reads app.json first and then passes it to this function. We only add
// one thing that app.json cannot say: whether the INTERNET permission is removed.
//
// - development build: INTERNET stays (the dev client talks to Metro on the PC).
// - preview and production builds: INTERNET is removed. eas.json sets
//   HERDLY_BLOCK_INTERNET=1 for those two profiles. The app never goes online
//   (see docs/release.md for what was checked).
//
// A blocked permission becomes <uses-permission tools:node="remove"> in the
// manifest, which also removes it when a library tries to add it.
// scripts/check-config.ts tests all of this.

module.exports = ({ config }) => {
  const blockInternet = process.env.HERDLY_BLOCK_INTERNET === '1';
  const blocked = config.android?.blockedPermissions ?? [];
  return {
    ...config,
    android: {
      ...config.android,
      blockedPermissions: blockInternet ? [...blocked, 'android.permission.INTERNET'] : blocked,
    },
  };
};
