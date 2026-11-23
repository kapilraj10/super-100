// Keeps the app installable on tablets, Chromebooks and Android XR.
//
// "orientation": "portrait" in app.json makes Expo write
// android:screenOrientation="portrait" on MainActivity. Google Play treats that
// as an implied *required* <uses-feature android.hardware.screen.portrait>,
// which filters out devices without a portrait screen (Play Console warning:
// "Required hardware feature declarations are restricting your app's
// availability"). Declaring the feature explicitly with required="false"
// overrides the implied requirement while keeping the portrait lock on phones.
const { withAndroidManifest } = require("expo/config-plugins");

const OPTIONAL_FEATURES = [
  "android.hardware.screen.portrait",
  "android.hardware.screen.landscape",
];

module.exports = function withOptionalScreenFeatures(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest["uses-feature"] = manifest["uses-feature"] || [];

    for (const name of OPTIONAL_FEATURES) {
      const existing = manifest["uses-feature"].find(
        (f) => f.$["android:name"] === name,
      );
      if (existing) {
        existing.$["android:required"] = "false";
      } else {
        manifest["uses-feature"].push({
          $: { "android:name": name, "android:required": "false" },
        });
      }
    }
    return cfg;
  });
};
