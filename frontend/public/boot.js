// Before the first paint (index.html, #neon-boot): MemoChat's loader in its own colours and name.
// A file rather than inline: the site's security policy only runs scripts it serves itself.
if (location.pathname.startsWith("/messages")) document.documentElement.dataset.boot = "chat";

// The fonts (Inter, Caveat), asked for from here rather than by a <link> in index.html: there, a
// network that does not answer (weak 4G, Wi-Fi without internet) held the whole start, no cat and
// no app, until it gave up. Added like this, nothing waits for them: the app starts in the phone's
// font, then switches when they come.
{
  const fonts = document.createElement("link");
  fonts.rel = "stylesheet";
  fonts.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Caveat:wght@600;700&display=swap";
  document.head.appendChild(fonts);
}
