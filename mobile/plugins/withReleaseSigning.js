// Expo config plugin: signs local Android release builds with the Google Play
// upload key. `npx expo prebuild` regenerates android/, so the signing setup is
// added here instead of by hand. It reads android/keystore.properties
// (storeFile, storePassword, keyAlias, keyPassword); that file and the keystore
// are git-ignored. Without the file, release builds fall back to Expo's default
// (debug) signing, which Google Play rejects. EAS builds ignore this and use
// credentials.json or EAS-managed credentials instead.
const { withAppBuildGradle } = require('expo/config-plugins')

const MARKER = '// New Horizon upload signing'

const LOAD = `${MARKER}
def nhKeystorePropertiesFile = rootProject.file('keystore.properties')
def nhKeystoreProperties = new Properties()
if (nhKeystorePropertiesFile.exists()) {
    nhKeystorePropertiesFile.withInputStream { nhKeystoreProperties.load(it) }
}
`

const CONFIG = `
        upload {
            if (nhKeystorePropertiesFile.exists()) {
                storeFile rootProject.file(nhKeystoreProperties['storeFile'])
                storePassword nhKeystoreProperties['storePassword']
                keyAlias nhKeystoreProperties['keyAlias']
                keyPassword nhKeystoreProperties['keyPassword']
            }
        }`

function addReleaseSigning(gradle) {
  if (gradle.includes(MARKER)) return gradle
  let out = gradle.replace(/\nandroid\s*\{/, (m) => `\n${LOAD}${m}`)
  out = out.replace(/signingConfigs\s*\{/, (m) => `${m}${CONFIG}`)
  // Point only the release build type at the upload key.
  out = out.replace(
    /(release\s*\{[^{}]*?)signingConfig\s+signingConfigs\.debug/,
    '$1signingConfig nhKeystorePropertiesFile.exists() ? signingConfigs.upload : signingConfigs.debug'
  )
  if (!out.includes('signingConfigs.upload')) {
    throw new Error('withReleaseSigning: could not find the release signingConfig in app/build.gradle')
  }
  return out
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = addReleaseSigning(cfg.modResults.contents)
    return cfg
  })
}
module.exports.addReleaseSigning = addReleaseSigning
