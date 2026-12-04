import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:edusenseai/features/landing/app_landing_screen.dart';

void main() {
  group('AppLandingScreen Cinematic UI & Animation Tests', () {
    testWidgets('AppLandingScreen renders hero branding, tagline, and carousel', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: AppLandingScreen(),
        ),
      );
      await tester.pump(const Duration(milliseconds: 100));

      // Brand headers
      expect(find.text('EduSense AI'), findsOneWidget);
      expect(find.text('MOBILE'), findsOneWidget);
      expect(
        find.text('ADAPTIVE UNIVERSITY LEARNING ECOSYSTEM'),
        findsOneWidget,
      );
      expect(
        find.text('Education Reimagined.\nAt Your Fingertips.'),
        findsOneWidget,
      );
      expect(
        find.text('Learn Smarter. Adapt Faster. Achieve More.'),
        findsOneWidget,
      );

      // Slide 1 title is visible
      expect(find.text('Roadmap-Driven Concept Maps'), findsOneWidget);

      // Role tabs
      expect(find.text('Student'), findsOneWidget);
      expect(find.text('Faculty'), findsOneWidget);
      expect(find.text('Admin'), findsOneWidget);

      // Action buttons
      expect(find.text('Register'), findsOneWidget);
      expect(find.text('Get Started'), findsOneWidget);
    });

    testWidgets('AppLandingScreen switches role tabs to show capability details', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: AppLandingScreen(),
        ),
      );
      await tester.pump(const Duration(milliseconds: 100));

      // Default student benefit
      expect(
        find.text('Roadmap-inspired adaptive concept map graph'),
        findsOneWidget,
      );

      // Scroll to Faculty tab and tap
      final facultyTab = find.text('Faculty');
      await tester.ensureVisible(facultyTab);
      await tester.pump(const Duration(milliseconds: 100));
      await tester.tap(facultyTab);
      await tester.pump(const Duration(milliseconds: 300));

      expect(
        find.text('Student doubt consultation schedule manager'),
        findsOneWidget,
      );

      // Scroll to Admin tab and tap
      final adminTab = find.text('Admin');
      await tester.ensureVisible(adminTab);
      await tester.pump(const Duration(milliseconds: 100));
      await tester.tap(adminTab);
      await tester.pump(const Duration(milliseconds: 300));

      expect(
        find.text('Institutional telemetry & user management'),
        findsOneWidget,
      );
    });
  });
}
