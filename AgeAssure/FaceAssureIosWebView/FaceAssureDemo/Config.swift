import Foundation

enum Config {
    /// Backend: ../FaceAssureSimpleBackend. localhost works in the Simulator. On a physical device, use your Mac's
    /// address (the backend prints it on start) through the FACEASSURE_BACKEND_URL environment variable
    /// in the Xcode scheme (Edit Scheme > Run > Arguments), e.g. `http://192.168.0.10:3000`.
    static let backendURL: URL = {
        if let value = ProcessInfo.processInfo.environment["FACEASSURE_BACKEND_URL"], let url = URL(string: value) {
            return url
        }
        return URL(string: "http://localhost:3000")!
    }()
}
