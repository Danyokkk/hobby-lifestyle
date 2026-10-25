import reflex as rx

class TabState(rx.State):
    active_tab: str = "into"

def index() -> rx.Component:
    return rx.center(
        rx.vstack(
            rx.heading("Приложение с вкладками Reflex", size="6"),
            
            rx.tabs.root(
                rx.tabs.list(
                    rx.tabs.trigger("Into", value="into"),
                    rx.tabs.trigger("FollowUp", value="followup"),
                    rx.tabs.trigger("Hello Tab", value="hello_tab"),
                    rx.tabs.trigger("World Tab", value="world_tab"),
                ),
                
    
                rx.tabs.content(
                    rx.card(rx.text("Содержимое первой вкладки (Into)")),
                    value="into",
                ),
                rx.tabs.content(
                    rx.card(rx.text("Содержимое второй вкладки (FollowUp)")),
                    value="followup",
                ),
                rx.tabs.content(
                    rx.card(rx.text("Hello", size="5", weight="bold")),
                    value="hello_tab",
                ),
                rx.tabs.content(
                    rx.card(rx.text("World", size="5", weight="bold")),
                    value="world_tab",
                ),
                
                value=TabState.active_tab,
                on_change=TabState.set_active_tab,
                width="400px",
            ),
            spacing="4",
            padding="2em",
        ),
        width="100vw",
        height="100vh",
    )

app = rx.App()
app.add_page(index)