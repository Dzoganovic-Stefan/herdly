// Expo reads app.json first and then passes it to this function. app.json holds
// the REAL app (id com.dzoganovic.herdly). This function only changes what
// differs between a development build and a release build.
//
// HERDLY_VARIANT is set per profile in eas.json:
//   "release"     (preview and production): the real app. Real id, name
//                 "Herdly", and the INTERNET permission is removed (the app
//                 never goes online, see docs/release.md).
//   anything else (the development profile, and a local `expo start` or
//   `expo prebuild` where nothing is set): a SEPARATE app. Id ends in ".dev",
//   name "Herdly Dev", its own link scheme, INTERNET kept (the dev client
//   talks to Metro on the PC). It has its own database, so it can never touch
//   real farm data. The real id needs the explicit word "release": a typo or a
//   forgotten variable falls on the safe side.
//
// The development build also has its own icons (assets/dev/, made by
// scripts/make-dev-icons.ts: warm colours and a DEV bar), so the two apps
// cannot be mixed up on the phone.
//
// A blocked permission becomes <uses-permission tools:node="remove"> in the
// manifest, which also removes it when a library tries to add it.
// scripts/check-config.ts tests all of this.

module.exports = ({ config }) => {
  const release = process.env.HERDLY_VARIANT === 'release';
  const blocked = config.android?.blockedPermissions ?? [];

  if (release) {
    return {
      ...config,
      android: { ...config.android, blockedPermissions: [...blocked, 'android.permission.INTERNET'] },
    };
  }
  return {
    ...config,
    name: `${config.name} Dev`,
    scheme: `${config.scheme}-dev`,
    icon: './assets/dev/icon.png',
    ios: { ...config.ios, bundleIdentifier: `${config.ios?.bundleIdentifier}.dev` },
    android: {
      ...config.android,
      package: `${config.android?.package}.dev`,
      blockedPermissions: blocked,
      adaptiveIcon: {
        ...config.android?.adaptiveIcon,
        foregroundImage: './assets/dev/android-icon-foreground.png',
        backgroundImage: './assets/dev/android-icon-background.png',
        monochromeImage: './assets/dev/android-icon-monochrome.png',
      },
    },
  };
};
