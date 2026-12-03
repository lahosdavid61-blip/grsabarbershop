# Asset permissions and provenance

Updated 3 December 2026.

| Asset | Origin and use | Permission and processing |
| --- | --- | --- |
| public/images/details/tool-study.jpg | An original generated editorial still life of scissors and a comb, commissioned for this implementation. It depicts generic tools. | Used as a labeled tool study. Local JPEG master, three desktop widths and three landscape mobile crops in AVIF and WebP produced before dev/build, with a JPEG fallback. Never listed among the studio's portfolio images. |
| public/brand/grsa.jpg | Original black-and-gold 150 × 150 studio mark supplied by the requester and matched to the studio’s Instagram profile image. | Used at the requester’s direction in the header, footer, loading screen and default icons. The original graphic preserves the lettering. |
| Staff, haircut and venue photography | [Requester-supplied Instagram](https://www.instagram.com/hair_studio_grsa/) and the [supplied Google listing](https://www.google.com/search?kgmid=%2Fg%2F11zd89k_nv). | Four Instagram haircut photos appear in the private preview as documented below. The gallery contains no Google, staff or venue photos. Owner uploads record source, permission and three-language descriptions. Light and dark logos have independent upload slots. |
| Scissors, clipper, comb, strand, interface icons and map marker | Original geometric paths in Art.tsx and public/animations/map-shears.svg. | Created for this project. The illustrations carry no claim about the business's equipment. |
| Cinzel and DM Sans | Locally served Fontsource packages, Latin and Latin Extended subsets. | SIL Open Font License. License files ship with each installed package. [Cinzel](https://fonts.google.com/specimen/Cinzel) · [DM Sans](https://fonts.google.com/specimen/DM+Sans). |
| Interactive map | OpenFreeMap tiles, OpenMapTiles and OpenStreetMap contributors. | MapLibre reads style attribution. Optional loads require consent. Authorized custom providers must include their attribution and allow the intended use. [Provider](https://openfreemap.org/) · [OSM copyright](https://www.openstreetmap.org/copyright). |
| Before/after pairs | Reserved for genuinely paired owner-authorized images. | No pairs supplied. The range control appears only when both roles share a pair ID. |

A separate public/brand, public/images/salon, public/images/haircuts, public/images/team, public/images/details, public/videos and public/animations path is reserved for curated local assets. Database-managed uploads use the protected admin upload path and a published-only /media endpoint. An approved logo automatically supplies the favicon, Apple touch icon and 192/512 px PWA icons. The optional dark logo supplies the dark-mode favicon.

### Studio Instagram gallery, 3 December 2026

The four 640 × 640 photographs in `public/images/haircuts` are studio post covers selected from the official profile at the requester's direction for the private preview. They are served locally as WebP with localized descriptions. The gallery viewer links each image to its original post. The [gallery data](../src/data/instagram-gallery.json) uses each post's shortcode as the filename. Confirm commercial reuse with the studio before public deployment. Approved owner uploads take precedence.
