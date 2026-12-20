"use client";
import { Provider } from "react-redux";
import store from "@/src/frontend/redux/store";
import { AuthProvider } from "@/src/frontend/hooks/useAuth";
import { Toaster } from "react-hot-toast";
import MetaPixel from "@/src/frontend/components/Tracking/MetaPixel";
import ConsentBanner from "@/src/frontend/components/Tracking/ConsentBanner";
import Persistence from "@/src/frontend/components/Persistence";

export default function Providers({ children }) {
  return (
    <Provider store={store}>
      <AuthProvider>
        <Persistence />
        <MetaPixel />
        <ConsentBanner />
        <Toaster position="top-center" toastOptions={{ duration: 2600 }} />
        {children}
      </AuthProvider>
    </Provider>
  );
}
