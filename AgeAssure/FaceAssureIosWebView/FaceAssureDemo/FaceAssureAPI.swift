import Foundation

struct SessionResponse: Decodable {
    let sessionId: String
    let url: URL
}

enum APIError: LocalizedError {
    case http(Int)
    var errorDescription: String? {
        switch self {
        case .http(let code): return "Backend returned HTTP \(code)"
        }
    }
}

/// Talks to the demo backend (../FaceAssureSimpleBackend).
struct FaceAssureAPI {
    var baseURL: URL = Config.backendURL
    var session: URLSession = .shared

    /// Asks the backend to sign a JWT; returns the FaceAssure URL (with ?token=...) to load.
    func createSession(age: Int = 18) async throws -> SessionResponse {
        var request = URLRequest(url: baseURL.appendingPathComponent("sessions"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["age": age])
        let (data, response) = try await session.data(for: request)
        if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
            throw APIError.http(http.statusCode)
        }
        return try JSONDecoder().decode(SessionResponse.self, from: data)
    }
}
