import "./globals.css";
import NavBar from "@/components/NavBar";
export const metadata = { title: "FoodRescue", description: "Food waste prediction and redistribution system" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><NavBar />{children}</body></html>;
}
