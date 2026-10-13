// Blocks screenshots and screen recording inside the native Zoom meeting UI.
//
// The Zoom Meeting SDK shows the meeting in its OWN activities (us.zoom.* /
// com.zipow.*), so the FLAG_SECURE set by expo-screen-capture on MainActivity
// does not reach them. This plugin registers an ActivityLifecycleCallbacks in
// MainApplication that adds FLAG_SECURE to every Zoom activity as it is
// created — screenshots come out black and screen recorders capture nothing.
const { withMainApplication } = require("expo/config-plugins");

const MARKER = "// @generated secure-zoom-activities";

const IMPORTS = [
  "import android.app.Activity",
  "import android.os.Bundle",
  "import android.view.WindowManager",
];

const CALLBACKS = `
    ${MARKER}
    registerActivityLifecycleCallbacks(object : ActivityLifecycleCallbacks {
      private fun isZoom(activity: Activity): Boolean {
        val name = activity.javaClass.name
        return name.startsWith("us.zoom.") || name.startsWith("com.zipow.")
      }
      override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
        if (isZoom(activity)) {
          activity.window.setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
          )
        }
      }
      override fun onActivityStarted(activity: Activity) {}
      override fun onActivityResumed(activity: Activity) {
        if (isZoom(activity)) {
          activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
      }
      override fun onActivityPaused(activity: Activity) {}
      override fun onActivityStopped(activity: Activity) {}
      override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
      override fun onActivityDestroyed(activity: Activity) {}
    })
`;

module.exports = function withSecureZoomActivities(config) {
  return withMainApplication(config, (cfg) => {
    if (cfg.modResults.language !== "kt") {
      throw new Error("withSecureZoomActivities expects a Kotlin MainApplication");
    }
    let src = cfg.modResults.contents;
    if (src.includes(MARKER)) return cfg;

    for (const line of IMPORTS) {
      if (!src.includes(line)) {
        src = src.replace(/^(package [^\n]+\n)/m, `$1\n${line}`);
      }
    }

    const anchor = /(override fun onCreate\(\) \{\s*\n\s*super\.onCreate\(\)\n)/;
    if (!anchor.test(src)) {
      throw new Error("withSecureZoomActivities: could not find MainApplication.onCreate");
    }
    src = src.replace(anchor, `$1${CALLBACKS}`);

    cfg.modResults.contents = src;
    return cfg;
  });
};
