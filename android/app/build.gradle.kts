// The game as an Android app: the files in public/ packed as the app's assets, shown full screen in
// a WebView. Build: cd android && gradle assembleDebug (needs the Android SDK: ANDROID_HOME or local.properties)
plugins { id("com.android.application") }

android {
    namespace = "se.lillasparvagen.game"
    compileSdk = 35
    defaultConfig {
        applicationId = "se.lillasparvagen.game"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1"
    }
    sourceSets["main"].assets.srcDirs("../../public")
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies { implementation("androidx.webkit:webkit:1.12.1") }
