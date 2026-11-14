import reflex as rx

config = rx.Config(
    app_name="project5",
    # The app ships its own stylesheet (assets/styles.css), so no Tailwind or
    # Radix theme is loaded; the sitemap helps search engines find the pages.
    plugins=[rx.plugins.SitemapPlugin()],
    # Self-hosted: no floating "Built with Reflex" badge over the tab bar.
    show_built_with_reflex=False,
)
