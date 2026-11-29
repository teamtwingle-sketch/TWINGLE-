import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../api/client.dart';
import '../models/user.dart';

class SwipeCard extends StatelessWidget {
  final User user;
  
  const SwipeCard({super.key, required this.user});

  @override
  Widget build(BuildContext context) {
    final imageUrl = user.photos.isNotEmpty
        ? ApiClient.getMediaUrl(user.photos[0])
        : '';

    Widget fallbackAvatar() => Container(
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFFFFE4E6), Color(0xFFFCE7F3)],
            ),
          ),
          child: const Center(
            child: Icon(
              Icons.person_rounded,
              size: 96,
              color: Color(0xFFFDA4AF),
            ),
          ),
        );

    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.1),
            blurRadius: 10,
            spreadRadius: 2,
          )
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(20),
        child: Stack(
          fit: StackFit.expand,
          children: [
            imageUrl.isNotEmpty
                ? CachedNetworkImage(
                    imageUrl: imageUrl,
                    fit: BoxFit.cover,
                    placeholder: (context, url) =>
                        const Center(child: CircularProgressIndicator()),
                    errorWidget: (context, url, error) => fallbackAvatar(),
                  )
                : fallbackAvatar(),
            Container(
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Colors.transparent, Colors.black87],
                  stops: [0.6, 1.0],
                ),
              ),
            ),
            Positioned(
              bottom: 20,
              left: 20,
              right: 20,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${user.firstName}, ${user.age ?? ""}',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 28,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  if (user.district != null)
                    Text(
                      user.district!.toUpperCase(),
                      style: const TextStyle(color: Colors.white70, fontSize: 14),
                    ),
                  const SizedBox(height: 8),
                  if (user.bio != null)
                  Text(
                    user.bio!,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: Colors.white, fontStyle: FontStyle.italic),
                  ),
                ],
              ),
            )
          ],
        ),
      ),
    );
  }
}
