import { CardPreviewOverlay } from "./CardPreviewOverlay";
import { Footer } from "./Footer";
import Nav from "./Nav";
import { Suspense } from "react";
import { Outlet } from "react-router";
import { Loading } from "./Loading";
import { ScrollToTop } from "./ScrollToTop";
import { Toaster } from "./components/ui/toaster";
import { TooltipProvider } from "./components/ui/tooltip";
import { useHistorySync } from "./hooks/useHistorySync";
import { useSettingsSync } from "./hooks/useSettingsSync";
import { useScrollToTopOnNavigate } from "./hooks/useScrollToTopOnNavigate";
import { ScanProgressBar } from "./components/ScanProgressBar";

export const App = () => {
  useHistorySync();
  useSettingsSync();
  useScrollToTopOnNavigate();
  return (
    <TooltipProvider>
      <main className="flex h-full min-h-screen w-full flex-col items-center bg-zinc-900 text-zinc-100">
        <ScanProgressBar />
        <div className="flex w-full max-w-screen-2xl flex-grow flex-col items-center">
          <Toaster />
          <div className="flex min-h-screen w-full flex-grow flex-col items-center gap-6 px-4 py-4 sm:px-6 sm:py-6 md:gap-12 md:px-12">
            <Nav />
            <div className="flex w-full flex-grow flex-col">
              <Suspense fallback={<Loading size="lg" />}>
                <Outlet />
              </Suspense>
            </div>
          </div>
          <ScrollToTop />
        </div>
        <Footer />
        <CardPreviewOverlay />
      </main>
    </TooltipProvider>
  );
};
