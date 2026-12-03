Project files for Rooms 2-6
===========================

Make one folder per finished project:  projects/p2, projects/p3, projects/p4, projects/p5, projects/p6
(Room 2 = p2 ... Room 6 = p6)

Put inside it:
  slide1.jpg, slide2.jpg, ...   16:9 JPG or PNG, about 1600 px wide (Keynote/Figma: Export -> Images)
  demo.mp4                      optional, H.264, 1-2 minutes, under ~20 MB
                                (or upload to YouTube as Unlisted and use the link instead)

Then open content.js, find the project in PROJECTS and fill in its media:

  media: {
    slides: ['projects/p2/slide1.jpg', 'projects/p2/slide2.jpg'],
    video: 'projects/p2/demo.mp4',
    github: 'https://github.com/<username>/<repo>'
  }

Anything left empty shows "coming soon" in the game.
Before uploading: no real IP addresses, emails or passwords in the slides, and photos stripped of GPS data.
