import { Component, type ReactNode } from "react";

/** A class because React offers error boundaries no other way. */
export class ErrorBoundary extends Component<
  { readonly children: ReactNode },
  { readonly hasFailed: boolean }
> {
  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  override state = { hasFailed: false };

  override render(): ReactNode {
    return this.state.hasFailed ? (
      <p role="alert">
        Something went wrong while showing this. Start a new chat.
      </p>
    ) : (
      this.props.children
    );
  }
}
