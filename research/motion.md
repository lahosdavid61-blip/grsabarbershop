# Motion in The Precision Cut

| Interaction | Implementation |
| --- | --- |
| Studio opening | The first visit in a tab and every document reload show the studio logo. The loader waits for the logo, hero image and fonts, with a 2.3-second minimum and a 2.95-second fail-open timeout. Refreshing a visitor page returns to its language homepage. Reduced-motion mode keeps the mark still. |
| Hero | A clipped image plane and staggered, masked headline reveal. Fine pointer movement shifts the frame by at most three pixels per axis. Coarse pointers get a four-pixel, viewport-bound scroll shift. |
| Price sheet | IntersectionObserver initiates a single movement of the clipper body, a short blade oscillation and an inline wipe of the list. |
| Section transitions | A few section headings use a single clipping motion. The hair-strand paths draw around inside-page headlines. |
| Portfolio | A comb moves when an actual category changes. A native modal handles focus, the Escape key and background inertness. The viewer accepts horizontal swipes and arrow keys. |
| Booking | A slight desktop pull and arrow movement accompany the main action, with a press state on touch devices. The confirmed backend state alone displays the scissor and check sequence. |
| Map | A verified destination receives one short camera move and a scissors pin. Range animation consumes only real routing coordinates. Drag, keyboard and touch controls are explicitly enabled. The visitor can stop the camera and return to normal scrolling. |
| Brand | An uploaded logo is shown in its original proportions. Its container is animated, leaving the artwork intact. |
| Reduced motion | The full intro is skipped and nonessential transitions become instant. Static layouts and all actions remain usable. |

Native CSS, SVG and small observer/event handlers implement the effects. No perpetual WebGL hero or animation library is needed. MapLibre is imported after consent and visibility. Map resources and listeners are released on unmount or preference changes.
