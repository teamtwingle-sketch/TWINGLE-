import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../../api/client.dart';
import '../../providers/auth_provider.dart';
import 'package:provider/provider.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthProvider>().currentUser;
    final photoUrl = (user != null && user.photos.isNotEmpty)
        ? ApiClient.getMediaUrl(user.photos[0])
        : '';

    return Scaffold(
      appBar: AppBar(
        title: const Text("My Profile"),
        centerTitle: true,
        actions: [
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: () => context.read<AuthProvider>().logout(),
          )
        ],
      ),
      body: user == null
          ? const Center(child: CircularProgressIndicator())
          : SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                   CircleAvatar(
                     radius: 50,
                     backgroundColor: const Color(0xFFFFE4E6),
                     child: photoUrl.isNotEmpty
                         ? ClipOval(
                             child: CachedNetworkImage(
                               imageUrl: photoUrl,
                               width: 100,
                               height: 100,
                               fit: BoxFit.cover,
                               errorWidget: (context, url, error) => const Icon(
                                 Icons.person_rounded,
                                 size: 48,
                                 color: Color(0xFFFDA4AF),
                               ),
                             ),
                           )
                         : const Icon(
                             Icons.person_rounded,
                             size: 48,
                             color: Color(0xFFFDA4AF),
                           ),
                   ),
                   const SizedBox(height: 16),
                   Text(
                     user.firstName,
                     style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold),
                   ),
                   Text(user.bio ?? "No bio yet"),
                   const SizedBox(height: 32),
                   const Card(
                     child: Padding(
                       padding: EdgeInsets.all(16.0),
                       child: Text("Edit Profile features coming soon..."),
                     ),
                   )
                ],
              ),
            ),
    );
  }
}
