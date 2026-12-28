import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'razorpay_checkout_service.dart';

Future<RazorpayCheckoutResult> openDesktopBrowserCheckout({
  required String keyId,
  required String orderId,
  required int amountPaise,
  required String merchantName,
  required String description,
  required String currency,
  String? email,
  String? phone,
  String? customerName,
}) async {
  final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
  final completer = Completer<RazorpayCheckoutResult>();
  Timer? timeoutTimer;

  Future<void> finish(RazorpayCheckoutResult result) async {
    timeoutTimer?.cancel();
    if (!completer.isCompleted) {
      completer.complete(result);
    }
    await server.close(force: true).catchError((_) {});
  }

  timeoutTimer = Timer(const Duration(minutes: 5), () {
    finish(
      const RazorpayCheckoutResult(
        success: false,
        cancelled: true,
        errorMessage: 'Razorpay browser checkout timed out after 5 minutes.',
      ),
    );
  });

  final optionsJson = jsonEncode({
    'key': keyId,
    'amount': amountPaise,
    'currency': currency,
    'name': merchantName.isNotEmpty ? merchantName : 'YOTERS',
    'description': description,
    'order_id': orderId,
    'prefill': {
      if (customerName != null && customerName.trim().isNotEmpty)
        'name': customerName.trim(),
      if (email != null && email.trim().isNotEmpty) 'email': email.trim(),
      if (phone != null && phone.trim().isNotEmpty) 'contact': phone.trim(),
    },
    'theme': {'color': '#E23744'},
  });

  final htmlPage = '''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>YOTERS · Razorpay Checkout</title>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f8f9fb;
      color: #1c1c1c;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
    }
    .card {
      background: #fff;
      border-radius: 16px;
      padding: 28px 32px;
      max-width: 420px;
      width: 90%;
      text-align: center;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.08);
    }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; color: #555; margin: 0 0 20px; line-height: 1.5; }
    button {
      background: #E23744;
      color: #fff;
      border: none;
      border-radius: 10px;
      padding: 12px 20px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1 id="title">Opening Razorpay Checkout...</h1>
    <p id="status">Complete your payment of ₹${(amountPaise / 100).toStringAsFixed(2)} in the Razorpay popup. You can return to the YOTERS app once done.</p>
    <button id="retryBtn" type="button" onclick="launchCheckout()">Pay Now with Razorpay</button>
  </div>
  <script>
    const baseOptions = $optionsJson;
    let settled = false;

    async function postResult(path, payload) {
      if (settled) return;
      settled = true;
      await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload || {})
      }).catch(() => {});
    }

    function launchCheckout() {
      if (typeof Razorpay === 'undefined') {
        document.getElementById('title').textContent = 'Razorpay SDK failed to load';
        document.getElementById('status').textContent = 'Check your internet connection and click Pay Now to retry.';
        return;
      }
      const rzp = new Razorpay({
        ...baseOptions,
        modal: {
          ondismiss: function () {
            if (!settled) {
              document.getElementById('title').textContent = 'Payment Cancelled';
              document.getElementById('status').textContent = 'You closed the Razorpay window. Return to the YOTERS app or click below to try again.';
              postResult('/cancel', { cancelled: true, message: 'Payment cancelled by user' });
            }
          }
        },
        handler: async function (response) {
          document.getElementById('title').textContent = 'Payment Received!';
          document.getElementById('status').textContent = 'Verifying your payment in the YOTERS app. You can close this browser tab.';
          document.getElementById('retryBtn').style.display = 'none';
          await postResult('/callback', response);
        }
      });
      rzp.on('payment.failed', function (resp) {
        document.getElementById('title').textContent = 'Payment Failed';
        const msg = (resp && resp.error && resp.error.description) || 'Razorpay payment failed';
        document.getElementById('status').textContent = msg;
        postResult('/cancel', { cancelled: false, message: msg });
      });
      rzp.open();
    }

    window.addEventListener('load', launchCheckout);
  </script>
</body>
</html>''';

  server.listen((HttpRequest req) async {
    if (req.method == 'GET' && req.uri.path == '/') {
      req.response.headers.contentType = ContentType.html;
      req.response.write(htmlPage);
      await req.response.close();
      return;
    }

    if (req.method == 'POST' && req.uri.path == '/callback') {
      final raw = await utf8.decoder.bind(req).join();
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      req.response.statusCode = 200;
      req.response.write('OK');
      await req.response.close();
      await finish(
        RazorpayCheckoutResult(
          success: true,
          paymentId: decoded['razorpay_payment_id']?.toString(),
          orderId: decoded['razorpay_order_id']?.toString() ?? orderId,
          signature: decoded['razorpay_signature']?.toString(),
        ),
      );
      return;
    }

    if (req.method == 'POST' && req.uri.path == '/cancel') {
      final raw = await utf8.decoder.bind(req).join();
      Map<String, dynamic> decoded = {};
      try {
        decoded = jsonDecode(raw) as Map<String, dynamic>;
      } catch (_) {}
      req.response.statusCode = 200;
      req.response.write('OK');
      await req.response.close();
      await finish(
        RazorpayCheckoutResult(
          success: false,
          cancelled: decoded['cancelled'] == true,
          errorMessage: decoded['message']?.toString() ??
              'Razorpay payment was not completed.',
        ),
      );
      return;
    }

    req.response.statusCode = 404;
    await req.response.close();
  });

  final checkoutUrl = 'http://127.0.0.1:${server.port}/';
  try {
    if (Platform.isWindows) {
      await Process.start('cmd', ['/c', 'start', '', checkoutUrl]);
    } else if (Platform.isMacOS) {
      await Process.start('open', [checkoutUrl]);
    } else if (Platform.isLinux) {
      await Process.start('xdg-open', [checkoutUrl]);
    }
  } catch (e) {
    await finish(
      RazorpayCheckoutResult(
        success: false,
        errorMessage: 'Failed to launch browser for Razorpay checkout: $e',
      ),
    );
  }

  return completer.future;
}
