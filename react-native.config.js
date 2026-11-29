// Simulator proof builds only (EAS profile "simulator", .eas/workflows/proof-recording.yml).
//
// Real, confirmed EAS failure (build d30992d4, XCODE_BUILD_ERROR):
//   ld: building for 'iOS-simulator', but linking in object file
//   (.../Pods/MLImage/Frameworks/MLImage.framework/MLImage[arm64][2](GMLImage.o)) built for 'iOS'
// Google ML Kit (pulled in by rn-mlkit-ocr, the plate / document text reader) has no arm64
// simulator slice, so the app can't link for the Apple-silicon simulator. The simulator copy
// leaves that one module out; its JS side only throws when text recognition is actually called
// (node_modules/rn-mlkit-ocr/src/NativeRnMlkitOcr.ts), and the proof run never scans a plate.
// Phone builds (TestFlight, App Store) are unchanged: this is empty unless EAS_BUILD_PROFILE is
// "simulator".
module.exports = {
  dependencies:
    process.env.EAS_BUILD_PROFILE === "simulator" ? { "rn-mlkit-ocr": { platforms: { ios: null } } } : {},
};
