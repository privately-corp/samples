import Foundation

@MainActor
final class VerificationViewModel: ObservableObject {
    enum State {
        case idle
        case creatingSession
        case verifying(URL)
        case failed(String)
    }

    @Published private(set) var state: State = .idle

    private let api: FaceAssureAPI
    private var sessionTask: Task<Void, Never>?

    init(api: FaceAssureAPI = FaceAssureAPI()) {
        self.api = api
    }

    func start() {
        sessionTask?.cancel()
        state = .creatingSession
        sessionTask = Task { [weak self] in
            guard let self else { return }
            do {
                let session = try await api.createSession()
                state = .verifying(session.url)
            } catch is CancellationError {
                // reset() or a new start() took over
            } catch {
                state = .failed(error.localizedDescription)
            }
        }
    }

    func reset() {
        sessionTask?.cancel()
        sessionTask = nil
        state = .idle
    }
}
