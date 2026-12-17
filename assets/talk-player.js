document.querySelectorAll(".talk-player").forEach((link) => {
  link.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();

    const player = document.createElement("iframe");
    player.className = "talk-embed";
    player.src = link.dataset.embed;
    player.title = link.getAttribute("aria-label").slice("Play: ".length);
    player.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
    player.allowFullscreen = true;
    link.replaceWith(player);
    player.focus();
  });
});
