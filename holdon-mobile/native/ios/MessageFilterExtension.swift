// OPTIONAL, UNTESTED. iOS Message Filter extension. Apple only runs this for messages from UNKNOWN senders,
// and only after the user enables it in Settings > Messages > Unknown & Spam. It cannot read other apps or known contacts.
// Setup: Xcode > File > New > Target > Message Filter Extension. Add engine.js (same file as the app) to the target.
// With Expo, create the target with a config plugin such as @bacons/apple-targets, then add this file to it.
import IdentityLookup
import JavaScriptCore

final class MessageFilterExtension: ILMessageFilterExtension {}

extension MessageFilterExtension: ILMessageFilterQueryHandling {
    func handle(_ queryRequest: ILMessageFilterQueryRequest,
                context: ILMessageFilterExtensionContext,
                completion: @escaping (ILMessageFilterQueryResponse) -> Void) {
        let response = ILMessageFilterQueryResponse()
        response.action = .none
        if let body = queryRequest.messageBody, let s = Self.score(body), s >= 70 { response.action = .junk }
        completion(response)
    }

    /// Runs the same JavaScript engine as the app, inside the extension, fully offline.
    private static let js: JSContext? = {
        guard let url = Bundle(for: MessageFilterExtension.self).url(forResource: "engine", withExtension: "js"),
              let src = try? String(contentsOf: url, encoding: .utf8), let c = JSContext() else { return nil }
        c.evaluateScript("var module = { exports: {} };")
        c.evaluateScript(src)
        return c
    }()

    private static func score(_ text: String) -> Int? {
        guard let f = js?.objectForKeyedSubscript("analyzeText"),
              let r = f.call(withArguments: [text]),
              let s = r.objectForKeyedSubscript("score") else { return nil }
        return Int(s.toInt32())
    }
}
