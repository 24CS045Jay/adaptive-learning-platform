import 'package:flutter/material.dart';

/// Design tokens and brand color palette for EduSense AI.
/// Aligned with the official website's design system (Plus Jakarta Sans, Slate 900, Academic Royal Blue).
class AppColors {
  AppColors._();

  // Core Brand Colors (exact web tokens from src/styles.css)
  static const Color primary = Color(0xFF1D4ED8); // Academic Royal Blue
  static const Color primaryHover = Color(0xFF1E40AF);
  static const Color ring = Color(0xFF2563EB);
  static const Color navy = Color(0xFF0F172A); // Slate 900
  static const Color softBlue = Color(0xFFEFF6FF);
  static const Color background = Color(0xFFF8FAFC); // Page Canvas
  static const Color cardBackground = Color(0xFFFFFFFF);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color secondary = Color(0xFFF1F5F9);

  // AI Gradient & Brand Accents
  static const Color gold = Color(0xFFD97706); // Amber 600
  static const Color orange = Color(0xFFF97316); // Orange 500
  static const Color amberDark = Color(0xFFB45309); // Amber 700
  static const Color cyan = Color(0xFF0284C7); // Sky 600

  // Semantic & Feedback Colors
  static const Color success = Color(0xFF16A34A);
  static const Color successLight = Color(0xFFDCFCE7);
  static const Color warning = Color(0xFFF59E0B);
  static const Color warningLight = Color(0xFFFEF3C7);
  static const Color error = Color(0xFFDC2626);
  static const Color errorLight = Color(0xFFFEE2E2);
  static const Color info = Color(0xFF0284C7); // Sky 600 Info

  // Neutral Colors & Text
  static const Color textPrimary = Color(0xFF0F172A);
  static const Color textSecondary = Color(0xFF64748B);
  static const Color textTertiary = Color(0xFF94A3B8);
  static const Color border = Color(0xFFE2E8F0);
  static const Color divider = Color(0xFFF1F5F9);
  static const Color input = Color(0xFFCBD5E1);

  // Extended Slate Tokens
  static const Color primaryNavy = Color(0xFF0F172A);
  static const Color accentCyan = Color(0xFF0284C7);
  static const Color deepSlate = Color(0xFF0F172A);
  static const Color slate100 = Color(0xFFF1F5F9);
  static const Color slate200 = Color(0xFFE2E8F0);
  static const Color slate300 = Color(0xFFCBD5E1);
  static const Color slate400 = Color(0xFF94A3B8);
  static const Color slate500 = Color(0xFF64748B);
  static const Color slate600 = Color(0xFF475569);

  // Authentic Brand Gradients from Web
  static const LinearGradient brandGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [primary, navy],
  );

  static const LinearGradient aiGradient = LinearGradient(
    begin: Alignment.centerLeft,
    end: Alignment.centerRight,
    colors: [gold, orange, amberDark],
  );

  static const LinearGradient heroGradient = LinearGradient(
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
    colors: [softBlue, background],
  );
}
