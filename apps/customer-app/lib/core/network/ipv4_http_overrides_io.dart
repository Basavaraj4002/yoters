import 'dart:io';

/// Prefers IPv4 DNS resolution before IPv6 so external HTTPS hosts (such as
/// OpenStreetMap tiles) work reliably on Android emulators where IPv6 routes
/// fail with ECONNREFUSED.
class Ipv4PreferredHttpOverrides extends HttpOverrides {
  @override
  HttpClient createHttpClient(SecurityContext? context) {
    final client = super.createHttpClient(context);
    client.connectionFactory = (Uri uri, String? proxyHost, int? proxyPort) async {
      final host = proxyHost ?? uri.host;
      final port =
          proxyPort ?? (uri.hasPort ? uri.port : (uri.scheme == 'https' ? 443 : 80));

      dynamic target = host;
      if (proxyHost == null && InternetAddress.tryParse(host) == null) {
        final ipv4 = await InternetAddress.lookup(
          host,
          type: InternetAddressType.IPv4,
        ).catchError((_) => <InternetAddress>[]);
        if (ipv4.isNotEmpty) {
          target = ipv4.first;
        }
      }

      final task = await Socket.startConnect(target, port);
      if (uri.scheme == 'https' && proxyHost == null) {
        return ConnectionTask.fromSocket(
          task.socket.then(
            (sock) => SecureSocket.secure(sock, host: uri.host, context: context),
          ),
          task.cancel,
        );
      }
      return task;
    };
    return client;
  }
}

void installIpv4PreferredHttpOverrides() {
  HttpOverrides.global = Ipv4PreferredHttpOverrides();
}
