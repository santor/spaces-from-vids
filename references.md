# 3D Spaces From Videos — References

_Collected during brainstorming, 2026-08-21_

## Core technology: 3D Gaussian Splatting (3DGS)

The current state-of-the-art for photorealistic, walkable 3D scenes from video.
Works from plain video — LiDAR not required (only iPhone Pro models have LiDAR anyway; base iPhone 16 does not).

- [Gaussian Splatting: The Complete Guide (2026) — THE FUTURE 3D](https://www.thefuture3d.com/gaussian-splatting/)
  - 2026: radiance fields becoming a fundamental imaging medium; OpenUSD ratified GS support April 2026 (interop with Omniverse, Pixar tools, Apple Vision Pro)
  - Zillow, CoStar, Realtor.com, DJI shipped Gaussian Splatting support in 2025

## Open-source building blocks

- **COLMAP** — structure-from-motion, camera pose estimation from video frames
- **Nerfstudio / gsplat** — 3DGS training pipelines (Python/CUDA)
- **Brush** — cross-platform 3DGS trainer (Rust/WebGPU)
- **Three.js / PlayCanvas (SuperSplat) splat viewers** — browser-based walkthroughs, mobile-friendly
- **Apple RoomPlan API** — LiDAR-based parametric room capture (walls, doors, windows, furniture boxes) → floor plans, collision geometry
- **ARKit** — camera poses + depth during capture, can replace/assist COLMAP

## Competition / prior art (real estate)

- [Matterport](https://matterport.com) — incumbent, dedicated cameras + phone capture, real estate marketing standard
- [Polycam](https://poly.cam/blog/how-to-create-floor-plans-using-your-iphone-in-10-minutes) — leading iPhone 3D scanning app (LiDAR + photogrammetry + 360), floor plans in ~10 min
- **Luma AI** — photorealistic phone capture (NeRF/splat-based)
- [Splat Tour](https://splattour.com/en) — "photorealistic 3D virtual tours from a phone video" — closest to this idea
- [Real Horizons — Gaussian Splatting for real estate](https://realhorizons.ai/blog/gaussian-splatting-for-real-estate/)
- [Splat Labs — virtual tours & GS](https://www.splatlabs.ai/blog/virtual-tours-real-estate-gaussian-splatting) · [real estate solutions](https://www.splatlabs.ai/solutions/real-estate)
- [DARK — 3D scans & splats for real estate](https://dark-render.com/splats/)
- [SplatSuite — premium 3DGS walkthroughs](https://splatsuite-client.vercel.app/)

## App comparisons

- [Polycam review — LiDAR vs Photo mode](https://3dwithus.com/polycam-3d-scanning-app-review-lidar-vs-photo-mode)
- [Best iPhone LiDAR apps 2026 — Scanbrix](https://www.scanbrix.com/blog/best-iphone-lidar-scanner-apps-2026)
- [Best LiDAR app for construction 2026 — Scan Manifold](https://www.scanmanifold.com/blog-posts/best-lidar-app-2026-manifold-for-contractors)

## Hard problems (later stages)

- **Furniture removal / "defurnishing"** — active research in 3D; 2D virtual staging is commercial today. Plan as a later stage.

## Candidate use cases beyond real estate

Insurance documentation, renovation & interior design planning, hotels / vacation rentals,
event venues, retail, construction progress tracking, cultural heritage / museums.
