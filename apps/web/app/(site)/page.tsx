import { Compare } from "@/site/home/Compare";
import { Containers } from "@/site/home/Containers";
import { Gallery } from "@/site/home/Gallery";
import { Hero } from "@/site/home/Hero";
import { HowItWorks } from "@/site/home/HowItWorks";
import { Install } from "@/site/home/Install";
import { NavListDemo } from "@/site/home/NavListDemo";
import { Presentations } from "@/site/home/Presentations";
import { Support } from "@/site/home/Support";
import { TabBarDemo } from "@/site/home/TabBarDemo";

export default function Home() {
  return (
    <main>
      <Hero />
      <Compare />
      <TabBarDemo />
      <Gallery />
      <Presentations />
      <NavListDemo />
      <Containers />
      <Install />
      <HowItWorks />
      <Support />
    </main>
  );
}
