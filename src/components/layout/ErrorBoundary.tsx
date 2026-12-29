import { Component, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import Button from '@/components/ui/Button';
import Container from '@/components/ui/Container';

class Boundary extends Component<{ page: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous: { page: string }) {
    // Another page may work fine.
    if (this.state.failed && previous.page !== this.props.page) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Container className="py-24 text-center">
        <div role="alert">
          <h1 className="font-display text-4xl">This page didn&apos;t load</h1>
          <p className="mt-4 text-ash">Something went wrong on our side. Reload the page, or try again in a few minutes.</p>
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button onClick={() => window.location.reload()}>Reload the page</Button>
          <Button href="/" variant="outline">Back to home</Button>
        </div>
      </Container>
    );
  }
}

/** Shows a message instead of an empty screen when a page crashes. React logs the error itself. */
export default function ErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <Boundary page={pathname}>{children}</Boundary>;
}
