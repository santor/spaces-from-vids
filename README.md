# 3DSpacesFromVids

Turn a phone video of an interior into a photorealistic 3D space you can walk through in the browser.

Film a walkthrough of a house or flat with an iPhone, run it through a reconstruction
pipeline (3D Gaussian Splatting), and get a shareable web walkthrough — the kind of
experience real estate tours offer, built from open-source parts.

## Status

🧠 **Design phase.** This is an open-source side/learning project. See
[docs/superpowers/specs/2026-08-21-3d-spaces-from-vids-design.md](docs/superpowers/specs/2026-08-21-3d-spaces-from-vids-design.md)
for the design document and [references.md](references.md) for the research notes.

## The idea in one picture

```
iPhone video ──► pipeline (TS CLI) ──► scene package ──► web viewer (three.js)
                 ingest → frames →      splats.spz +      first-person
                 poses → train →        metadata.json     walkthrough
                 export
```

Every stage sits behind a swappable interface: local Mac training today, cloud GPU
tomorrow; stock camera video today, a custom ARKit capture app later; web viewer
today, WebXR/native later. The **scene package is the stable contract** between all
of them.

## Goals

1. **POC / private use** — scan my own home, walk through it in a browser
2. **Learn** — 3D reconstruction, Gaussian splatting, real-time rendering & navigation
3. **Open source** — build in the open, reusable by others
4. **Later**: custom iOS capture app (ARKit + LiDAR), cloud GPU backend, furniture removal
