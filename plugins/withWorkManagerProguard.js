const { withAppBuildGradle, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const WORKMANAGER_PROGUARD_RULES = `
# TipOff: Keep AndroidX WorkManager & Room database constructors for R8 full mode
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }
-keep class androidx.work.** { *; }
-keep class * extends androidx.work.Worker { <init>(android.content.Context, androidx.work.WorkerParameters); }
-keep class * extends androidx.work.ListenableWorker { <init>(android.content.Context, androidx.work.WorkerParameters); }
-keep class * extends androidx.work.InputMerger { <init>(); }
-keep class expo.modules.backgroundtask.** { *; }
`;

const WINDOWS_CMAKE_STAGING = `
    // Avoid Windows 260-char Ninja object path limit during local builds
    if (System.getProperty("os.name").toLowerCase().contains("windows")) {
        def customNinja = System.getenv("NINJA_EXE")
        if (customNinja) {
            defaultConfig {
                externalNativeBuild {
                    cmake {
                        arguments "-DCMAKE_MAKE_PROGRAM=" + customNinja.replace("\\\\", "/")
                    }
                }
            }
        }
        externalNativeBuild {
            cmake {
                buildStagingDirectory = file("C:/t")
            }
        }
    }
`;

function withWorkManagerProguard(config) {
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const proguardPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro'
      );
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, 'utf8');
        if (!current.includes('androidx.work.impl.WorkDatabase_Impl')) {
          fs.writeFileSync(
            proguardPath,
            `${current.trimEnd()}\n${WORKMANAGER_PROGUARD_RULES}`,
            'utf8'
          );
        }
      }
      return modConfig;
    },
  ]);

  config = withAppBuildGradle(config, (modConfig) => {
    if (!modConfig.modResults.contents.includes('buildStagingDirectory')) {
      modConfig.modResults.contents = modConfig.modResults.contents.replace(
        /android\s*\{/,
        `android {${WINDOWS_CMAKE_STAGING}`
      );
    }
    return modConfig;
  });

  return config;
}

module.exports = withWorkManagerProguard;
