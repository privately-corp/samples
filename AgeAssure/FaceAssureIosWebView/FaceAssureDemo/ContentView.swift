import SwiftUI

struct ContentView: View {
    @StateObject private var viewModel = VerificationViewModel()

    var body: some View {
        NavigationStack {
            content
                .navigationTitle("FaceAssure Demo")
                .navigationBarTitleDisplayMode(.inline)
        }
    }

    @ViewBuilder
    private var content: some View {
        switch viewModel.state {
        case .idle:
            VStack(spacing: 16) {
                Text("Runs the FaceAssure age check in a web view.")
                    .multilineTextAlignment(.center)
                    .foregroundColor(.secondary)
                Button("Start age check") { viewModel.start() }
                    .buttonStyle(.borderedProminent)
            }
            .padding()

        case .creatingSession:
            ProgressView("Requesting token…")

        case .verifying(let url):
            VStack(spacing: 0) {
                FaceAssureWebView(url: url)
                Text("The result is sent to your webhook, not to this app.")
                    .font(.footnote)
                    .foregroundColor(.secondary)
                    .padding(.top, 8)
                Button("Close", role: .cancel) { viewModel.reset() }
                    .padding()
            }

        case .failed(let message):
            VStack(spacing: 16) {
                Text("Something went wrong").font(.headline)
                Text(message).foregroundColor(.secondary).multilineTextAlignment(.center)
                Button("Try again") { viewModel.start() }
                    .buttonStyle(.borderedProminent)
            }
            .padding()
        }
    }
}

#Preview {
    ContentView()
}
