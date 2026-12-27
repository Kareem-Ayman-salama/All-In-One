import 'dart:io';

import 'package:ain_mobile/src/core/api/api_envelope.dart';
import 'package:dio/dio.dart';

/// Verifies the mobile decoder against an isolated Laravel API.
Future<void> main() async {
  final base = Uri.parse(Platform.environment['AIN_API_BASE_URL'] ?? '');
  if (base.host != '127.0.0.1' || base.path != '/api/v1') {
    throw ArgumentError('Set AIN_API_BASE_URL to the local acceptance API.');
  }
  final client = Dio(
    BaseOptions(
      baseUrl: base.toString(),
      headers: {'Accept': 'application/json', 'X-AIN-Client': 'flutter'},
      connectTimeout: const Duration(seconds: 4),
      receiveTimeout: const Duration(seconds: 6),
    ),
  );
  try {
    final health = await client.get<Object?>('/health/ready');
    final ready = ApiEnvelope.fromJson(
      readJsonObject(health.data),
      readJsonObject,
    );
    if (ready.requestId.isEmpty || ready.data['status'] != 'ready') {
      throw StateError('Backend readiness check failed');
    }
    final response = await client.get<Object?>('/public/courses');
    final catalog = ApiEnvelope.fromJson(
      readJsonObject(response.data),
      readJsonObjectList,
    );
    final course = catalog.data.singleWhere(
      (item) => item['slug'] == 'nahw-from-foundations-to-mastery',
    );
    if (catalog.requestId.isEmpty || course['priceMinor'] != 0) {
      throw StateError('Invalid catalog envelope or free course price');
    }
    stdout.writeln('Laravel readiness, mobile decoding and free course passed');
  } finally {
    client.close();
  }
}
