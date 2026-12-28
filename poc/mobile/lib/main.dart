import 'package:flutter/material.dart';

import 'chat_page.dart';
import 'connection.dart';
import 'pairing_page.dart';

const cobalt = Color(0xFF2563EB);
const coral = Color(0xFFE07A5F);
const offWhite = Color(0xFFF8FAFC);
const slate = Color(0xFF1E293B);

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(TetherCatApp(connection: TetherConnection(SecurePairingStore())..start()));
}

ThemeData buildTheme(Brightness b) {
  final dark = b == Brightness.dark;
  final scheme = ColorScheme.fromSeed(seedColor: cobalt, brightness: b).copyWith(
    primary: dark ? const Color(0xFF93C5FD) : cobalt,
    onPrimary: dark ? slate : Colors.white,
    surface: dark ? slate : offWhite,
    onSurface: dark ? offWhite : slate,
    tertiary: coral,
  );
  return ThemeData(colorScheme: scheme, scaffoldBackgroundColor: scheme.surface);
}

class TetherCatApp extends StatefulWidget {
  const TetherCatApp({super.key, required this.connection});
  final TetherConnection connection;
  @override
  State<TetherCatApp> createState() => _TetherCatAppState();
}

class _TetherCatAppState extends State<TetherCatApp> {
  late final _life = AppLifecycleListener(onResume: widget.connection.resume);

  @override
  void initState() {
    super.initState();
    _life;
  }

  @override
  void dispose() {
    _life.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'TetherCat',
        theme: buildTheme(Brightness.light),
        darkTheme: buildTheme(Brightness.dark),
        home: ListenableBuilder(
          listenable: widget.connection,
          builder: (_, _) => switch (widget.connection.state) {
            LinkState.loading => const Scaffold(body: Center(child: CircularProgressIndicator())),
            LinkState.unpaired => PairingPage(connection: widget.connection),
            _ => ChatPage(connection: widget.connection),
          },
        ),
      );
}
