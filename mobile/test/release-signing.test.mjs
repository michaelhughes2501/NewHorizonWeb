import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { addReleaseSigning } = require('../plugins/withReleaseSigning.js')

// Shape of the app/build.gradle that `expo prebuild` writes (trimmed).
const TEMPLATE = `apply plugin: "com.android.application"

android {
    defaultConfig {
        versionCode 1
    }
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled false
        }
    }
}
`

test('release builds use the upload key when keystore.properties exists', () => {
  const out = addReleaseSigning(TEMPLATE)
  assert.match(out, /def nhKeystorePropertiesFile = rootProject\.file\('keystore\.properties'\)/)
  assert.match(out, /signingConfigs \{\n {8}upload \{/)
  assert.match(out, /release \{[^}]*signingConfig nhKeystorePropertiesFile\.exists\(\) \? signingConfigs\.upload : signingConfigs\.debug/)
  // The debug build type keeps the debug key.
  assert.match(out, /debug \{\n {12}signingConfig signingConfigs\.debug\n {8}\}/)
})

test('running the plugin twice changes nothing more', () => {
  const once = addReleaseSigning(TEMPLATE)
  assert.equal(addReleaseSigning(once), once)
})

test('fails loudly if the template no longer matches', () => {
  assert.throws(() => addReleaseSigning('android {\n}\n'), /could not find the release signingConfig/)
})
