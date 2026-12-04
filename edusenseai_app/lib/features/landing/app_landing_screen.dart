import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/edusense_logo.dart';
import '../auth/login_screen.dart';
import '../auth/register_screen.dart';

/// A formal, professional, and cinematic animated landing page for EduSense AI.
///
/// Features:
/// - Real-time animated neural mesh and particle ambient canvas.
/// - Glowing pulsating EduSense AI emblem with chromatic aura.
/// - Cinematic typography and hero presentation.
/// - Interactive 4-slide feature carousel with live progress indicators.
/// - Role capability explorer (Student, Faculty, Admin).
/// - High-contrast calls-to-action routing to Login and Registration.
class AppLandingScreen extends StatefulWidget {
  const AppLandingScreen({super.key});

  @override
  State<AppLandingScreen> createState() => _AppLandingScreenState();
}

class _AppLandingScreenState extends State<AppLandingScreen>
    with TickerProviderStateMixin {
  late final AnimationController _ambientController;
  late final AnimationController _pulseController;
  late final AnimationController _entranceController;

  late final PageController _pageController;
  int _activeSlideIndex = 0;
  String _selectedRole = 'student';

  final List<_FeatureSlide> _slides = const [
    _FeatureSlide(
      badge: 'ADAPTIVE MASTERY',
      title: 'Roadmap-Driven Concept Maps',
      subtitle:
          'Dynamic knowledge graphs sequenced from your uploaded syllabus with live mastery tracking.',
      icon: Icons.account_tree_rounded,
      accentColor: AppColors.accentCyan,
      secondaryColor: AppColors.primary,
    ),
    _FeatureSlide(
      badge: '24/7 GROUNDED INTELLIGENCE',
      title: 'Contextual AI Tutor & Voice Barge-in',
      subtitle:
          'Instant textbook-cited answers with speech synthesis and interruption in English, Hindi, and Gujarati.',
      icon: Icons.auto_awesome,
      accentColor: Color(0xFF818CF8),
      secondaryColor: Color(0xFF4F46E5),
    ),
    _FeatureSlide(
      badge: 'COLLABORATIVE CLASSROOM',
      title: '1-on-1 Faculty Consultations',
      subtitle:
          'Book real-time doubt-clearing sessions with professors with automated Microsoft Teams integration.',
      icon: Icons.video_camera_front_rounded,
      accentColor: Color(0xFF34D399),
      secondaryColor: Color(0xFF059669),
    ),
    _FeatureSlide(
      badge: 'PREDICTIVE ANALYTICS',
      title: 'Institutional Telemetry & Insights',
      subtitle:
          'Spaced-repetition queues, personalized practice quizzes, and cognitive readiness telemetry.',
      icon: Icons.insights_rounded,
      accentColor: Color(0xFFFBBF24),
      secondaryColor: Color(0xFFD97706),
    ),
  ];

  @override
  void initState() {
    super.initState();

    // 1. Smooth ambient neural particle rotation & breathing
    _ambientController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 14),
    )..repeat();

    // 2. Logo glow pulse
    _pulseController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 3),
    )..repeat(reverse: true);

    // 3. Cinematic entrance stagger
    _entranceController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    )..forward();

    _pageController = PageController();
  }

  @override
  void dispose() {
    _ambientController.dispose();
    _pulseController.dispose();
    _entranceController.dispose();
    _pageController.dispose();
    super.dispose();
  }

  void _navigateToLogin({String? preselectedRole}) {
    Navigator.of(context).pushReplacement(
      PageRouteBuilder<void>(
        pageBuilder: (_, __, ___) => const LoginScreen(),
        transitionsBuilder: (_, animation, __, child) {
          return FadeTransition(opacity: animation, child: child);
        },
        transitionDuration: const Duration(milliseconds: 400),
      ),
    );
  }

  void _navigateToRegister() {
    Navigator.of(context).push(
      PageRouteBuilder<void>(
        pageBuilder: (_, __, ___) => const RegisterScreen(),
        transitionsBuilder: (_, animation, __, child) {
          return SlideTransition(
            position: Tween<Offset>(
              begin: const Offset(0, 0.1),
              end: Offset.zero,
            ).animate(
              CurvedAnimation(parent: animation, curve: Curves.easeOutCubic),
            ),
            child: FadeTransition(opacity: animation, child: child),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.of(context).size;

    return Scaffold(
      backgroundColor: const Color(0xFF070B14),
      body: Stack(
        children: [
          // 1. Cinematic Neural Mesh & Particle Canvas Background
          Positioned.fill(
            child: AnimatedBuilder(
              animation: _ambientController,
              builder: (context, _) {
                return CustomPaint(
                  painter: _CinematicNeuralPainter(
                    progress: _ambientController.value,
                  ),
                );
              },
            ),
          ),

          // 2. Ambient Gradient Light Cones
          Positioned(
            top: -120,
            left: size.width * 0.15,
            child: Container(
              width: 320,
              height: 320,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(
                  colors: [
                    AppColors.primary.withAlpha(90),
                    const Color(0xFF06B6D4).withAlpha(35),
                    Colors.transparent,
                  ],
                ),
              ),
            ),
          ),
          Positioned(
            bottom: -80,
            right: -60,
            child: Container(
              width: 280,
              height: 280,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(
                  colors: [
                    const Color(0xFF7C3AED).withAlpha(70),
                    Colors.transparent,
                  ],
                ),
              ),
            ),
          ),

          // 3. Foreground Interactive Content
          SafeArea(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Top Navigation Bar
                _buildTopBar(),

                // Scrollable Showcase Body
                Expanded(
                  child: SingleChildScrollView(
                    physics: const BouncingScrollPhysics(),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 22.0,
                      vertical: 10.0,
                    ),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 500),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.center,
                        children: [
                          const SizedBox(height: 12),

                          // Animated Hero Emblem
                          _buildCinematicHeroLogo(),
                          const SizedBox(height: 18),

                          // Institution Badge
                          _buildOfficialPillBadge(),
                          const SizedBox(height: 14),

                          // Hero Headlines
                          _buildHeroHeadlines(),
                          const SizedBox(height: 28),

                          // Interactive Feature Carousel
                          _buildFeatureCarousel(),
                          const SizedBox(height: 24),

                          // Platform Role Explorer
                          _buildRoleExplorer(),
                          const SizedBox(height: 28),
                        ],
                      ),
                    ),
                  ),
                ),

                // Bottom Fixed Actions
                _buildBottomActionBar(),
              ],
            ),
          ),
        ],
      ),
    );
  }

  /// Top Bar with subtle Brand Mark and Skip Action
  Widget _buildTopBar() {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20.0, vertical: 8.0),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            children: [
              const EduSenseMark(size: EduSenseMarkSize.xs),
              const SizedBox(width: 8),
              const Text(
                'EduSense AI',
                style: TextStyle(
                  fontSize: 15.5,
                  fontWeight: FontWeight.w800,
                  color: Colors.white,
                  letterSpacing: -0.2,
                ),
              ),
              const SizedBox(width: 6),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: AppColors.accentCyan.withAlpha(30),
                  borderRadius: BorderRadius.circular(6),
                  border: Border.all(
                    color: AppColors.accentCyan.withAlpha(80),
                    width: 0.8,
                  ),
                ),
                child: const Text(
                  'MOBILE',
                  style: TextStyle(
                    fontSize: 9.5,
                    fontWeight: FontWeight.w800,
                    color: AppColors.accentCyan,
                    letterSpacing: 0.8,
                  ),
                ),
              ),
            ],
          ),
          TextButton(
            onPressed: () => _navigateToLogin(),
            style: TextButton.styleFrom(
              foregroundColor: Colors.white70,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            ),
            child: const Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  'Sign In',
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w600,
                    color: Colors.white,
                  ),
                ),
                SizedBox(width: 4),
                Icon(Icons.arrow_forward_ios_rounded, size: 12, color: Colors.white70),
              ],
            ),
          ),
        ],
      ),
    );
  }

  /// Glowing Pulsing Logo
  Widget _buildCinematicHeroLogo() {
    return AnimatedBuilder(
      animation: _pulseController,
      builder: (context, child) {
        final glowScale = 1.0 + (_pulseController.value * 0.08);
        final glowOpacity = 0.35 + (_pulseController.value * 0.35);

        return Stack(
          alignment: Alignment.center,
          children: [
            // Ambient Aura Halo
            Transform.scale(
              scale: glowScale,
              child: Container(
                width: 90,
                height: 90,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  boxShadow: [
                    BoxShadow(
                      color: AppColors.primary.withOpacity(glowOpacity),
                      blurRadius: 38,
                      spreadRadius: 8,
                    ),
                    BoxShadow(
                      color: AppColors.accentCyan.withOpacity(glowOpacity * 0.6),
                      blurRadius: 48,
                      spreadRadius: 4,
                    ),
                  ],
                ),
              ),
            ),
            // Core Logo
            const EduSenseMark(size: EduSenseMarkSize.lg),
          ],
        );
      },
    );
  }

  /// Official Institution Badge
  Widget _buildOfficialPillBadge() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B).withAlpha(180),
        borderRadius: BorderRadius.circular(24),
        border: Border.all(
          color: Colors.white.withAlpha(35),
          width: 1,
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 7,
            height: 7,
            decoration: const BoxDecoration(
              color: AppColors.accentCyan,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 8),
          const Text(
            'ADAPTIVE UNIVERSITY LEARNING ECOSYSTEM',
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w700,
              color: Color(0xFFE2E8F0),
              letterSpacing: 1.1,
            ),
          ),
        ],
      ),
    );
  }

  /// Hero Headlines and Dynamic Gradient Typography
  Widget _buildHeroHeadlines() {
    return Column(
      children: [
        ShaderMask(
          shaderCallback: (bounds) => const LinearGradient(
            colors: [
              Colors.white,
              Color(0xFFE0E7FF),
              AppColors.accentCyan,
            ],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ).createShader(bounds),
          child: const Text(
            'Education Reimagined.\nAt Your Fingertips.',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 27,
              fontWeight: FontWeight.w900,
              color: Colors.white,
              height: 1.25,
              letterSpacing: -0.6,
            ),
          ),
        ),
        const SizedBox(height: 10),
        const Text(
          'Learn Smarter. Adapt Faster. Achieve More.',
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w600,
            color: AppColors.accentCyan,
            letterSpacing: 0.3,
          ),
        ),
        const SizedBox(height: 8),
        const Padding(
          padding: EdgeInsets.symmetric(horizontal: 16.0),
          child: Text(
            'Interactive roadmap concept maps, 24/7 cited AI tutoring, and seamless faculty doubt consultations engineered for mobile devices.',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w400,
              color: Color(0xFF94A3B8),
              height: 1.5,
            ),
          ),
        ),
      ],
    );
  }

  /// Interactive 4-Slide Feature Carousel
  Widget _buildFeatureCarousel() {
    return Column(
      children: [
        SizedBox(
          height: 195,
          child: PageView.builder(
            controller: _pageController,
            itemCount: _slides.length,
            onPageChanged: (idx) {
              setState(() => _activeSlideIndex = idx);
            },
            itemBuilder: (context, index) {
              final item = _slides[index];
              return _buildSlideCard(item);
            },
          ),
        ),
        const SizedBox(height: 14),

        // Carousel Indicators
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: List.generate(_slides.length, (i) {
            final isActive = i == _activeSlideIndex;
            return AnimatedContainer(
              duration: const Duration(milliseconds: 300),
              margin: const EdgeInsets.symmetric(horizontal: 3),
              width: isActive ? 22 : 6,
              height: 6,
              decoration: BoxDecoration(
                color: isActive
                    ? _slides[i].accentColor
                    : Colors.white.withAlpha(40),
                borderRadius: BorderRadius.circular(4),
              ),
            );
          }),
        ),
      ],
    );
  }

  Widget _buildSlideCard(_FeatureSlide slide) {
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 4),
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: const Color(0xFF0F172A).withAlpha(220),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: slide.accentColor.withAlpha(70),
          width: 1.2,
        ),
        boxShadow: [
          BoxShadow(
            color: slide.accentColor.withAlpha(25),
            blurRadius: 18,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(9),
                decoration: BoxDecoration(
                  color: slide.accentColor.withAlpha(30),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                    color: slide.accentColor.withAlpha(100),
                    width: 1,
                  ),
                ),
                child: Icon(slide.icon, color: slide.accentColor, size: 22),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      slide.badge,
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w800,
                        color: slide.accentColor,
                        letterSpacing: 0.9,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      slide.title,
                      style: const TextStyle(
                        fontSize: 15.5,
                        fontWeight: FontWeight.w700,
                        color: Colors.white,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            slide.subtitle,
            style: const TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w400,
              color: Color(0xFFCBD5E1),
              height: 1.45,
            ),
          ),
        ],
      ),
    );
  }

  /// Role Capability Explorer
  Widget _buildRoleExplorer() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFF0B132B).withAlpha(190),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: Colors.white.withAlpha(25),
          width: 1,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            'Explore Role Capabilities',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: Color(0xFF94A3B8),
              letterSpacing: 0.5,
            ),
          ),
          const SizedBox(height: 12),

          // Role Tabs
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: const Color(0xFF070B14),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: Colors.white.withAlpha(20)),
            ),
            child: Row(
              children: [
                _buildRoleTabItem('student', 'Student', Icons.school_outlined),
                _buildRoleTabItem('faculty', 'Faculty', Icons.co_present_outlined),
                _buildRoleTabItem('admin', 'Admin', Icons.admin_panel_settings_outlined),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Role Benefits Description
          _buildRoleDetails(),
        ],
      ),
    );
  }

  Widget _buildRoleTabItem(String roleKey, String title, IconData icon) {
    final isSelected = _selectedRole == roleKey;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() => _selectedRole = roleKey),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 200),
          padding: const EdgeInsets.symmetric(vertical: 8),
          decoration: BoxDecoration(
            color: isSelected ? AppColors.primary : Colors.transparent,
            borderRadius: BorderRadius.circular(10),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                icon,
                size: 15,
                color: isSelected ? Colors.white : const Color(0xFF94A3B8),
              ),
              const SizedBox(width: 5),
              Text(
                title,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
                  color: isSelected ? Colors.white : const Color(0xFF94A3B8),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildRoleDetails() {
    List<String> benefits = [];
    Color roleAccent = AppColors.primary;

    if (_selectedRole == 'student') {
      benefits = [
        'Roadmap-inspired adaptive concept map graph',
        '24/7 AI tutor with speech synthesis & citations',
        'Faculty 1-on-1 video doubt consultations',
        'Flashcard notebooks & practice assessments',
      ];
      roleAccent = AppColors.accentCyan;
    } else if (_selectedRole == 'faculty') {
      benefits = [
        'Student doubt consultation schedule manager',
        'Live Microsoft Teams meeting generation',
        'Curriculum document ingestion with RAG updates',
        'Cohort topic velocity and mastery analytics',
      ];
      roleAccent = const Color(0xFF38BDF8);
    } else {
      benefits = [
        'Institutional telemetry & user management',
        'Document review, ingest & approval workflows',
        'System logs, audit trails, and access control',
        'Real-time database and service health checks',
      ];
      roleAccent = const Color(0xFFA855F7);
    }

    return Column(
      children: benefits.map((b) {
        return Padding(
          padding: const EdgeInsets.symmetric(vertical: 3.5),
          child: Row(
            children: [
              Icon(Icons.check_circle_rounded, color: roleAccent, size: 16),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  b,
                  style: const TextStyle(
                    fontSize: 12,
                    color: Color(0xFFCBD5E1),
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
            ],
          ),
        );
      }).toList(),
    );
  }

  /// Bottom Call-To-Action Panel
  Widget _buildBottomActionBar() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
      decoration: BoxDecoration(
        color: const Color(0xFF070B14).withAlpha(240),
        border: const Border(
          top: BorderSide(color: Color(0xFF1E293B), width: 1),
        ),
      ),
      child: Row(
        children: [
          // Register Button
          Expanded(
            flex: 4,
            child: OutlinedButton(
              onPressed: _navigateToRegister,
              style: OutlinedButton.styleFrom(
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
                side: BorderSide(color: Colors.white.withAlpha(40)),
                backgroundColor: const Color(0xFF1E293B).withAlpha(120),
              ),
              child: const Text(
                'Register',
                style: TextStyle(
                  fontSize: 14.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ),
          const SizedBox(width: 12),

          // Primary Get Started / Sign In Button
          Expanded(
            flex: 6,
            child: Container(
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(14),
                boxShadow: [
                  BoxShadow(
                    color: AppColors.primary.withAlpha(130),
                    blurRadius: 18,
                    offset: const Offset(0, 4),
                  ),
                ],
              ),
              child: ElevatedButton(
                onPressed: () => _navigateToLogin(preselectedRole: _selectedRole),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                  elevation: 0,
                ),
                child: const Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      'Get Started',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.3,
                      ),
                    ),
                    SizedBox(width: 6),
                    Icon(Icons.arrow_forward_rounded, size: 18),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FeatureSlide {
  final String badge;
  final String title;
  final String subtitle;
  final IconData icon;
  final Color accentColor;
  final Color secondaryColor;

  const _FeatureSlide({
    required this.badge,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.accentColor,
    required this.secondaryColor,
  });
}

/// Custom painter rendering dynamic neural mesh nodes, orbital particles, and connections
class _CinematicNeuralPainter extends CustomPainter {
  final double progress;

  _CinematicNeuralPainter({required this.progress});

  @override
  void paint(Canvas canvas, Size size) {
    final linePaint = Paint()
      ..color = const Color(0xFF38BDF8).withAlpha(28)
      ..strokeWidth = 0.8
      ..style = PaintingStyle.stroke;

    final dotPaint = Paint()
      ..color = const Color(0xFF06B6D4).withAlpha(90)
      ..style = PaintingStyle.fill;

    final glowDotPaint = Paint()
      ..color = const Color(0xFF6366F1).withAlpha(140)
      ..style = PaintingStyle.fill;

    // Fixed reproducible seed nodes
    final nodes = <Offset>[
      Offset(size.width * 0.12, size.height * 0.10),
      Offset(size.width * 0.88, size.height * 0.15),
      Offset(size.width * 0.30, size.height * 0.32),
      Offset(size.width * 0.72, size.height * 0.40),
      Offset(size.width * 0.18, size.height * 0.58),
      Offset(size.width * 0.85, size.height * 0.65),
      Offset(size.width * 0.45, size.height * 0.78),
      Offset(size.width * 0.65, size.height * 0.90),
      Offset(size.width * 0.20, size.height * 0.92),
    ];

    // Animate subtle orbital displacement
    final animatedNodes = <Offset>[];
    for (int i = 0; i < nodes.length; i++) {
      final base = nodes[i];
      final phase = progress * 2 * math.pi + (i * 0.7);
      final dx = math.sin(phase) * 14.0;
      final dy = math.cos(phase * 0.8) * 12.0;
      animatedNodes.add(Offset(base.dx + dx, base.dy + dy));
    }

    // Draw connecting neural lines for nearby nodes
    for (int i = 0; i < animatedNodes.length; i++) {
      for (int j = i + 1; j < animatedNodes.length; j++) {
        final dist = (animatedNodes[i] - animatedNodes[j]).distance;
        if (dist < size.width * 0.55) {
          final alpha = (1.0 - (dist / (size.width * 0.55))).clamp(0.0, 1.0);
          linePaint.color = const Color(0xFF0284C7).withOpacity(alpha * 0.18);
          canvas.drawLine(animatedNodes[i], animatedNodes[j], linePaint);
        }
      }
    }

    // Draw neural node dots
    for (int i = 0; i < animatedNodes.length; i++) {
      final p = animatedNodes[i];
      final radius = (i % 3 == 0) ? 3.5 : 2.2;
      canvas.drawCircle(p, radius, (i % 2 == 0) ? dotPaint : glowDotPaint);
    }
  }

  @override
  bool shouldRepaint(covariant _CinematicNeuralPainter oldDelegate) {
    return oldDelegate.progress != progress;
  }
}
