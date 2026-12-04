import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../config/app_config.dart';
import '../theme/app_colors.dart';
import '../../providers/connectivity_provider.dart';

enum EduSenseMarkSize { xs, sm, md, lg, xl }

/// Official EduSense AI Brand Emblem Widget matching the web application design.
class EduSenseMark extends StatelessWidget {
  final EduSenseMarkSize size;
  final double? customSize;
  final bool showShadow;

  const EduSenseMark({
    super.key,
    this.size = EduSenseMarkSize.md,
    this.customSize,
    this.showShadow = true,
  });

  double get dimension {
    if (customSize != null) return customSize!;
    switch (size) {
      case EduSenseMarkSize.xs:
        return 28.0;
      case EduSenseMarkSize.sm:
        return 36.0;
      case EduSenseMarkSize.md:
        return 46.0;
      case EduSenseMarkSize.lg:
        return 60.0;
      case EduSenseMarkSize.xl:
        return 80.0;
    }
  }

  @override
  Widget build(BuildContext context) {
    final dim = dimension;
    final borderRadius = BorderRadius.circular(dim * 0.22);

    return Container(
      width: dim,
      height: dim,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: borderRadius,
        border: Border.all(color: AppColors.border, width: 1.0),
        boxShadow:
            showShadow
                ? [
                  BoxShadow(
                    color: AppColors.primary.withAlpha(25),
                    blurRadius: dim * 0.25,
                    offset: Offset(0, dim * 0.08),
                  ),
                ]
                : null,
      ),
      child: ClipRRect(
        borderRadius: borderRadius,
        child: Image.asset(
          'assets/images/edusense-logo-app-icon.jpg',
          fit: BoxFit.cover,
          errorBuilder: (context, error, stackTrace) {
            return Image.asset(
              'assets/images/edusense-logo.png',
              fit: BoxFit.contain,
              errorBuilder: (context, error, stackTrace) {
                // Headless test fallback
                return Container(
                  decoration: const BoxDecoration(
                    gradient: AppColors.brandGradient,
                  ),
                  child: Center(
                    child: Icon(
                      Icons.school_rounded,
                      color: Colors.white,
                      size: dim * 0.55,
                    ),
                  ),
                );
              },
            );
          },
        ),
      ),
    );
  }
}

/// Official EduSense AI Logo with authentic typography, gradient 'AI' mark,
/// and verified tagline matching the web platform.
class EduSenseLogo extends StatelessWidget {
  final EduSenseMarkSize size;
  final bool isVertical;
  final bool showSubtitle;
  final String? subtitle;

  const EduSenseLogo({
    super.key,
    this.size = EduSenseMarkSize.md,
    this.isVertical = false,
    this.showSubtitle = true,
    this.subtitle,
  });

  double get titleFontSize {
    switch (size) {
      case EduSenseMarkSize.xs:
        return 16.0;
      case EduSenseMarkSize.sm:
        return 19.0;
      case EduSenseMarkSize.md:
        return 22.0;
      case EduSenseMarkSize.lg:
        return 26.0;
      case EduSenseMarkSize.xl:
        return 32.0;
    }
  }

  double get subtitleFontSize {
    switch (size) {
      case EduSenseMarkSize.xs:
        return 10.0;
      case EduSenseMarkSize.sm:
        return 11.0;
      case EduSenseMarkSize.md:
        return 12.0;
      case EduSenseMarkSize.lg:
        return 13.0;
      case EduSenseMarkSize.xl:
        return 14.5;
    }
  }

  Widget _buildAiGradientText(double fontSize) {
    return ShaderMask(
      shaderCallback:
          (bounds) => const LinearGradient(
            colors: [
              Color(0xFFD97706), // Amber-600
              Color(0xFFF97316), // Orange-500
              Color(0xFFB45309), // Amber-700
            ],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ).createShader(bounds),
      child: Text(
        'AI',
        style: TextStyle(
          fontSize: fontSize,
          fontWeight: FontWeight.w900,
          color: Colors.white,
          letterSpacing: -0.5,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final titleSize = titleFontSize;
    final subSize = subtitleFontSize;
    final displaySubtitle = subtitle ?? AppConfig.appTagline;

    final titleRow = Row(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.baseline,
      textBaseline: TextBaseline.alphabetic,
      children: [
        Text(
          'EduSense',
          style: TextStyle(
            fontSize: titleSize,
            fontWeight: FontWeight.w800,
            color: AppColors.navy,
            letterSpacing: -0.5,
          ),
        ),
        const SizedBox(width: 4),
        _buildAiGradientText(titleSize),
      ],
    );

    if (isVertical) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          EduSenseMark(size: size),
          const SizedBox(height: 14),
          titleRow,
          if (showSubtitle) ...[
            const SizedBox(height: 6),
            Text(
              displaySubtitle,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: subSize,
                fontWeight: FontWeight.w500,
                color: AppColors.textSecondary,
                height: 1.35,
              ),
            ),
          ],
        ],
      );
    }

    return Row(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        EduSenseMark(size: size),
        const SizedBox(width: 12),
        Flexible(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              titleRow,
              if (showSubtitle) ...[
                const SizedBox(height: 2),
                Text(
                  displaySubtitle,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: subSize,
                    fontWeight: FontWeight.w500,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

/// Interactive Server Switcher & Diagnostics Badge
/// Displays the active backend URL and allows 1-tap switching between
/// Android Emulator (10.0.2.2:5000), Render Cloud, and Localhost.
class ServerStatusBadge extends StatelessWidget {
  const ServerStatusBadge({super.key});

  @override
  Widget build(BuildContext context) {
    final connectivity = Provider.of<ConnectivityProvider?>(context);
    final activeUrl = connectivity?.activeBaseUrl ?? AppConfig.apiBaseUrl;
    final isConnected = connectivity?.isConnected ?? false;
    final isChecking = connectivity?.isChecking ?? false;

    String label = 'Server: ';
    if (activeUrl.contains('10.0.2.2')) {
      label += 'Emulator (10.0.2.2)';
    } else if (activeUrl.contains('10.225.252.251')) {
      label += 'Wi-Fi PC (10.225.252.251:5000)';
    } else if (activeUrl.contains('onrender.com')) {
      label += 'Render Cloud';
    } else if (activeUrl.contains('localhost') || activeUrl.contains('127.0.0.1')) {
      label += 'Localhost (5000)';
    } else {
      label += activeUrl.replaceAll('http://', '').replaceAll('https://', '');
    }

    Color statusColor;
    if (isChecking) {
      statusColor = AppColors.info;
    } else if (isConnected) {
      statusColor = AppColors.success;
    } else {
      statusColor = AppColors.warning;
    }

    return InkWell(
      onTap: () => showServerSwitcherSheet(context),
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: isConnected ? AppColors.success.withAlpha(90) : AppColors.border,
            width: 1,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 8,
              height: 8,
              decoration: BoxDecoration(
                color: statusColor,
                shape: BoxShape.circle,
                boxShadow: [
                  BoxShadow(
                    color: statusColor.withAlpha(100),
                    blurRadius: 4,
                    spreadRadius: 1,
                  ),
                ],
              ),
            ),
            const SizedBox(width: 7),
            Text(
              label,
              style: const TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w600,
                color: AppColors.navy,
              ),
            ),
            const SizedBox(width: 4),
            const Icon(
              Icons.arrow_drop_down_rounded,
              size: 16,
              color: AppColors.textSecondary,
            ),
          ],
        ),
      ),
    );
  }
}

/// Opens the Server Switcher Bottom Sheet
void showServerSwitcherSheet(BuildContext context) {
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (ctx) => const _ServerSwitcherBottomSheet(),
  );
}

class _ServerSwitcherBottomSheet extends StatefulWidget {
  const _ServerSwitcherBottomSheet();

  @override
  State<_ServerSwitcherBottomSheet> createState() => _ServerSwitcherBottomSheetState();
}

class _ServerSwitcherBottomSheetState extends State<_ServerSwitcherBottomSheet> {
  final _customUrlController = TextEditingController();
  bool _isCustomSelected = false;

  @override
  void initState() {
    super.initState();
    final connectivity = Provider.of<ConnectivityProvider?>(context, listen: false);
    final active = connectivity?.activeBaseUrl ?? AppConfig.apiBaseUrl;
    if (!active.contains('10.0.2.2') &&
        !active.contains('onrender.com') &&
        !active.contains('localhost:5000')) {
      _isCustomSelected = true;
      _customUrlController.text = active;
    }
  }

  @override
  void dispose() {
    _customUrlController.dispose();
    super.dispose();
  }

  void _selectUrl(String url) {
    setState(() => _isCustomSelected = false);
    final connectivity = Provider.of<ConnectivityProvider?>(context, listen: false);
    if (connectivity != null) {
      connectivity.setBaseUrl(url);
    } else {
      AppConfig.setCustomBaseUrl(url);
    }
  }

  void _applyCustomUrl() {
    final custom = _customUrlController.text.trim();
    if (custom.isNotEmpty) {
      String formatted = custom;
      if (!formatted.startsWith('http://') && !formatted.startsWith('https://')) {
        formatted = 'http://$formatted';
      }
      final uri = Uri.tryParse(formatted);
      if (uri != null && uri.port == 0 && !formatted.contains('onrender.com') && !formatted.contains('vercel.app')) {
        formatted = '$formatted:5000';
      }
      _customUrlController.text = formatted;
      final connectivity = Provider.of<ConnectivityProvider?>(context, listen: false);
      if (connectivity != null) {
        connectivity.setBaseUrl(formatted);
      } else {
        AppConfig.setCustomBaseUrl(formatted);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final connectivity = Provider.of<ConnectivityProvider?>(context);
    final activeUrl = connectivity?.activeBaseUrl ?? AppConfig.apiBaseUrl;

    return Container(
      padding: EdgeInsets.only(
        top: 20,
        left: 20,
        right: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 24,
      ),
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: AppColors.border,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
            ),
            const SizedBox(height: 16),
            const Row(
              children: [
                Icon(Icons.dns_rounded, color: AppColors.primary, size: 22),
                SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Backend Gateway Configuration',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                          color: AppColors.navy,
                        ),
                      ),
                      Text(
                        'Select the server target for EduSense AI API requests',
                        style: TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 20),

            // Server Options
            _buildServerCard(
              title: 'Local Wi-Fi PC (Real Mobile Phone)',
              subtitle: 'Connects your phone to your PC via Wi-Fi on port 5000',
              url: AppConfig.currentWifiHostBaseUrl,
              icon: Icons.wifi_rounded,
              isActive: activeUrl == AppConfig.currentWifiHostBaseUrl && !_isCustomSelected,
              onTap: () => _selectUrl(AppConfig.currentWifiHostBaseUrl),
            ),
            const SizedBox(height: 10),
            _buildServerCard(
              title: 'Android Emulator',
              subtitle: 'Connects to Windows host Express server (port 5000)',
              url: AppConfig.androidEmulatorBaseUrl,
              icon: Icons.phone_android_rounded,
              isActive: activeUrl == AppConfig.androidEmulatorBaseUrl && !_isCustomSelected,
              onTap: () => _selectUrl(AppConfig.androidEmulatorBaseUrl),
            ),
            const SizedBox(height: 10),
            _buildServerCard(
              title: 'Render Cloud (Live Production)',
              subtitle: 'Live deployed cloud backend — works anywhere without local server',
              url: AppConfig.renderProductionBaseUrl,
              icon: Icons.cloud_done_rounded,
              isActive: activeUrl == AppConfig.renderProductionBaseUrl && !_isCustomSelected,
              onTap: () => _selectUrl(AppConfig.renderProductionBaseUrl),
            ),
            const SizedBox(height: 10),
            _buildServerCard(
              title: 'Localhost (Desktop / iOS)',
              subtitle: 'Direct localhost connection on port 5000',
              url: AppConfig.localhostBaseUrl,
              icon: Icons.computer_rounded,
              isActive: activeUrl == AppConfig.localhostBaseUrl && !_isCustomSelected,
              onTap: () => _selectUrl(AppConfig.localhostBaseUrl),
            ),
            const SizedBox(height: 10),

            // Custom IP Card
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: _isCustomSelected ? AppColors.softBlue : AppColors.surface,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(
                  color: _isCustomSelected ? AppColors.primary : AppColors.border,
                  width: _isCustomSelected ? 1.5 : 1,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.router_rounded, color: AppColors.navy, size: 20),
                      const SizedBox(width: 8),
                      const Expanded(
                        child: Text(
                          'Custom LAN / Wi-Fi Host',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: AppColors.navy,
                          ),
                        ),
                      ),
                      if (_isCustomSelected)
                        const Icon(Icons.check_circle_rounded, color: AppColors.primary, size: 18),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _customUrlController,
                          decoration: InputDecoration(
                            hintText: 'e.g. http://192.168.1.50:5000',
                            isDense: true,
                            contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(10),
                              borderSide: const BorderSide(color: AppColors.border),
                            ),
                            filled: true,
                            fillColor: Colors.white,
                          ),
                          onTap: () => setState(() => _isCustomSelected = true),
                        ),
                      ),
                      const SizedBox(width: 8),
                      ElevatedButton(
                        onPressed: () {
                          setState(() => _isCustomSelected = true);
                          _applyCustomUrl();
                        },
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                        ),
                        child: const Text('Apply', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            // Live Connection Diagnostics Box
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: (connectivity?.isConnected ?? false)
                    ? AppColors.successLight
                    : ((connectivity?.hasError ?? false) ? AppColors.warningLight : AppColors.surface),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: (connectivity?.isConnected ?? false)
                      ? AppColors.success.withAlpha(80)
                      : ((connectivity?.hasError ?? false) ? AppColors.warning.withAlpha(80) : AppColors.border),
                ),
              ),
              child: Row(
                children: [
                  Icon(
                    (connectivity?.isConnected ?? false)
                        ? Icons.check_circle_rounded
                        : ((connectivity?.hasError ?? false) ? Icons.warning_amber_rounded : Icons.sync_rounded),
                    color: (connectivity?.isConnected ?? false)
                        ? AppColors.success
                        : ((connectivity?.hasError ?? false) ? AppColors.warning : AppColors.primary),
                    size: 20,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          (connectivity?.isConnected ?? false)
                              ? 'Server Reachable (${connectivity?.health?.responseTimeMs ?? 0}ms)'
                              : ((connectivity?.isChecking ?? false)
                                  ? 'Testing connection...'
                                  : 'Server Status Check'),
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                            color: (connectivity?.isConnected ?? false)
                                ? AppColors.success
                                : ((connectivity?.hasError ?? false) ? const Color(0xFF92400E) : AppColors.navy),
                          ),
                        ),
                        Text(
                          activeUrl,
                          style: const TextStyle(
                            fontSize: 11,
                            fontFamily: 'monospace',
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (connectivity != null)
                    TextButton.icon(
                      onPressed: connectivity.checkConnectivity,
                      icon: const Icon(Icons.refresh_rounded, size: 14),
                      label: const Text('Test', style: TextStyle(fontSize: 12)),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            ElevatedButton(
              onPressed: () => Navigator.of(context).pop(),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              ),
              child: const Text('Done', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildServerCard({
    required String title,
    required String subtitle,
    required String url,
    required IconData icon,
    required bool isActive,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: isActive ? AppColors.softBlue : AppColors.surface,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: isActive ? AppColors.primary : AppColors.border,
            width: isActive ? 1.8 : 1,
          ),
        ),
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: isActive ? AppColors.primary : Colors.white,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Icon(icon, color: isActive ? Colors.white : AppColors.primary, size: 20),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text(
                        title,
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: AppColors.navy,
                        ),
                      ),
                      if (isActive) ...[
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                          decoration: BoxDecoration(
                            color: AppColors.primary,
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: const Text(
                            'ACTIVE',
                            style: TextStyle(
                              fontSize: 9,
                              fontWeight: FontWeight.w800,
                              color: Colors.white,
                              letterSpacing: 0.5,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: const TextStyle(fontSize: 11.5, color: AppColors.textSecondary),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    url,
                    style: const TextStyle(
                      fontSize: 10.5,
                      fontFamily: 'monospace',
                      color: AppColors.textTertiary,
                    ),
                  ),
                ],
              ),
            ),
            Icon(
              isActive ? Icons.radio_button_checked_rounded : Icons.radio_button_off_rounded,
              color: isActive ? AppColors.primary : AppColors.border,
              size: 20,
            ),
          ],
        ),
      ),
    );
  }
}
