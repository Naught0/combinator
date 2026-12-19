import { Toaster } from "sonner";
import { Footer } from "./Footer";
import Nav from "./Nav";
import { Outlet } from "react-router";
import { ScrollToTop } from "./ScrollToTop";
import { useHistorySync } from "./hooks/useHistorySync";

export const App = () => {
  useHistorySync();
  return (
    <main className="flex h-full min-h-screen w-full flex-col items-center bg-zinc-900 text-zinc-100">
      <div className="flex w-full flex-grow flex-col items-center md:max-w-screen-xl">
        <Toaster theme="dark" position="top-center" />
        <div className="flex min-h-screen w-full flex-grow flex-col items-center gap-6 px-6 py-6 md:gap-12 md:px-12">
          <Nav />
          <div className="flex w-full flex-grow flex-col">
            <Outlet />
          </div>
        </div>
        <ScrollToTop />
      </div>
      <Footer />
    </main>
  );
};
