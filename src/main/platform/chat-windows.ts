/** The extra windows, each showing one chat (F29). The main window is not one of them. */

/** The part of `BrowserWindow` needed here. */
export interface ChatWindow<Frame> {
  readonly webContents: {
    readonly mainFrame: Frame;
    send(channel: string, message: unknown): void;
  };
  isMinimized(): boolean;
  restore(): void;
  show(): void;
  focus(): void;
  close(): void;
  on(event: "closed", listener: () => void): unknown;
}

export class ChatWindows<Window extends ChatWindow<unknown>> {
  private readonly byChat = new Map<string, Window>();

  /** `create` builds and loads the window; `closed` is told its chat when it goes. */
  constructor(
    private readonly create: (chatId: string) => Window,
    private readonly closed: (chatId: string) => void,
  ) {}

  open(chatId: string): void {
    const existing = this.byChat.get(chatId);
    if (existing !== undefined) {
      if (existing.isMinimized()) existing.restore();
      existing.show();
      existing.focus();
      return;
    }
    const window = this.create(chatId);
    this.byChat.set(chatId, window);
    window.on("closed", () => {
      this.byChat.delete(chatId);
      this.closed(chatId);
    });
  }

  all(): readonly Window[] {
    return [...this.byChat.values()];
  }

  closeAll(): void {
    for (const window of this.all()) window.close();
  }
}
