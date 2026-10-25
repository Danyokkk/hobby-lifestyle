
import os
from pathlib import Path

import reflex as rx
from dotenv import load_dotenv
from openai import AsyncOpenAI

ENV_FILE = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_FILE, override=False)
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
MODEL_NAME = os.getenv("MODEL", "gpt-6-luna")
OPENAI_BASE_URL = os.getenv("OPENAI_BASE_URL")


class TabState(rx.State):
    active_tab: str = "description"

    chat_history: list[dict[str, str]] = [
        {
            "role": "assistant",
            "content": "Hello! How can I help you today?",
        }
    ]

    user_input: str = ""
    is_loading: bool = False

    @rx.event
    def change_tab(self, value: str):
        self.active_tab = value

    @rx.event
    def set_user_input(self, value: str):
        self.user_input = value

    @rx.event
    async def handle_chat_submit(self, form_data: dict):
        if self.is_loading:
            return

        query = form_data.get("message", self.user_input).strip()

        if not query:
            return
        api_key = os.getenv("OPENAI_API_KEY")

        model_name = os.getenv("MODEL", "gpt-6-luna")

        base_url = os.getenv("OPENAI_BASE_URL")

        if not api_key:
            self.chat_history.append({
                "role": "assistant",
                "content": (
                    "Configuration Error: OPENAI_API_KEY is missing.\n\n"
                    "Check your .env file and restart the Reflex backend."
                ),
            })
            yield
            return

        self.chat_history.append({
            "role": "user",
            "content": query,
        })

        messages = [
            {
                "role": item["role"],
                "content": item["content"],
            }
            for item in self.chat_history
            if item["role"] in ("user", "assistant")
        ]

        self.user_input = ""
        self.is_loading = True

        self.chat_history.append({
            "role": "assistant",
            "content": "",
        })

        yield

        try:
            client_options = {
                "api_key": api_key,
            }

            if base_url:
                client_options["base_url"] = base_url

            async with AsyncOpenAI(**client_options) as client:
                stream = await client.chat.completions.create(
                    model=model_name,
                    messages=messages,
                    stream=True,
                )

                async for chunk in stream:
                    if not chunk.choices:
                        continue

                    token = chunk.choices[0].delta.content

                    if token:
                        self.chat_history[-1]["content"] += token
                        yield

        except Exception as exc:
            error_message = f"API Error: {exc}"

            if self.chat_history[-1]["content"]:
                self.chat_history[-1]["content"] += (
                    f"\n\n{error_message}"
                )
            else:
                self.chat_history[-1]["content"] = error_message

        finally:
            self.is_loading = False
            yield


def chat_message(message: dict[str, str]) -> rx.Component:
    is_user = message["role"] == "user"

    return rx.flex(
        rx.box(
            rx.text(
                message["content"],
                white_space="pre-wrap",
                overflow_wrap="anywhere",
            ),
            background=rx.cond(
                is_user,
                "#2563eb",
                "#e5e7eb",
            ),
            color=rx.cond(
                is_user,
                "#ffffff",
                "#111827",
            ),
            padding="12px 16px",
            border_radius="14px",
            max_width=["90%", "85%", "75%"],
        ),
        justify=rx.cond(is_user, "end", "start"),
        width="100%",
        margin_bottom="12px",
    )


def description_page() -> rx.Component:
    return rx.vstack(
        rx.heading("Project Overview", size="7"),
        rx.text(
            "Welcome! "
            "In order to switch tabs select the descripotion in the upper left coner and use arrows to scroll.",
            size="4",
        ),
        rx.text(
            "Lorem Ipsum. "
            "Ipsum Lorem.",
            size="3",
            color="#6b7280",
        ),
        align="start",
        padding="40px",
        spacing="4",
        width="100%",
    )


def chat_page() -> rx.Component:
    return rx.flex(
        # Chat header.
        rx.box(
            rx.heading("AI chat", size="5"),
            padding="18px 22px",
            border_bottom="1px solid #d1d5db",
            background="#ffffff",
            width="100%",
        ),

        # Conversation history.
        rx.box(
            rx.vstack(
                rx.foreach(
                    TabState.chat_history,
                    chat_message,
                ),
                width="100%",
                spacing="0",
                align="stretch",
            ),
            flex="1",
            padding="20px",
            overflow_y="auto",
            width="100%",
            min_height="0",
        ),

        rx.form(
            rx.flex(
                rx.input(
                    name="message",
                    placeholder="Type a message...",
                    value=TabState.user_input,
                    on_change=TabState.set_user_input,
                    disabled=TabState.is_loading,
                    flex="1",
                    width="100%",
                    size="3",
                ),
                rx.button(
                    rx.cond(
                        TabState.is_loading,
                        rx.spinner(size="2"),
                        rx.text("Send"),
                    ),
                    type="submit",
                    disabled=TabState.is_loading,
                    loading=TabState.is_loading,
                    size="3",
                ),
                width="100%",
                spacing="3",
                align="center",
            ),
            on_submit=TabState.handle_chat_submit,
            padding="16px 20px",
            border_top="1px solid #d1d5db",
            background="#ffffff",
            width="100%",
        ),

        direction="column",
        height="100%",
        width="100%",
        min_width="0",
        background="#ffffff",
    )


def index() -> rx.Component:
    return rx.flex(
        rx.tabs.root(
            rx.flex(
                # Vertical sidebar.
                rx.tabs.list(
                    rx.tabs.trigger(
                        "Description",
                        value="description",
                        width="100%",
                    ),
                    rx.tabs.trigger(
                        "AI chat",
                        value="chat",
                        width="100%",
                    ),
                    orientation="vertical",
                    padding="20px 10px",
                    spacing="2",
                    width="200px",
                    min_width="200px",
                    height="100%",
                    background="#f3f4f6",
                    border_right="1px solid #d1d5db",
                ),

                # Main content.
                rx.box(
                    rx.tabs.content(
                        description_page(),
                        value="description",
                        width="100%",
                        height="100%",
                    ),
                    rx.tabs.content(
                        chat_page(),
                        value="chat",
                        width="100%",
                        height="100%",
                    ),
                    flex="1",
                    min_width="0",
                    height="100%",
                ),

                direction="row",
                spacing="0",
                align="stretch",
                width="100%",
                height="100%",
            ),
            value=TabState.active_tab,
            on_change=TabState.change_tab,
            width="100%",
            height="100%",
        ),
        width="100%",
        height="100vh",
        spacing="0",
        overflow="hidden",
    )


app = rx.App()
app.add_page(index, route="/",title="project5",)