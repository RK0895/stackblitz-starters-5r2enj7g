"use client";

import React from "react";
import DuckDBPlayground from "../components/DuckDBPlayground";

export default function Home() {
  // Force a fresh random image per render
  const randSig = Math.floor(Math.random() * 100000);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-animated text-zinc-900">
      {/* soft glow blobs */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-24 -left-24 h-80 w-80 rounded-full bg-orange-300/30 blur-3xl" />
        <div className="absolute top-1/3 -right-24 h-72 w-72 rounded-full bg-violet-300/30 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-emerald-300/30 blur-3xl" />
      </div>

      {/* HERO + ABOUT MERGED */}
      <section className="mx-auto max-w-7xl px-6 pt-16 pb-14">
        <div className="grid items-center gap-10 md:grid-cols-12">
          {/* Left side: About Me */}
          <div className="md:col-span-7">
            <h1 className="text-4xl font-extrabold leading-tight text-orange-600 md:text-5xl">
              Learn SQL by Solving Real Problems
            </h1>
            <p className="mt-4 max-w-3xl text-lg font-medium leading-relaxed text-zinc-700">
              Learn SQL by solving real, customer-centric Trust &amp; Safety problems. Practice live in your
              browser and earn badges for Fundamentals, Analyst Thinking, and Communication.
            </p>

            {/* About Me */}
            <div className="mt-8 shine rounded-3xl border card-glass p-6 shadow-md">
              <h2 className="text-2xl font-bold">Rohit</h2>
              <p className="mt-1 text-sm text-zinc-600">Brand Safety Analyst · Uber</p>
              <p className="mt-1 text-sm text-zinc-600">
                4 years experience in Trust &amp; Safety, SQL analytics, and issue escalation
              </p>

              <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-zinc-700">
                I started in Safety Support and grew into Analytics — building queries, dashboards, and crisp
                stakeholder communication to improve customer experience and surface platform issues. I focus on
                Executional Excellence, Problem-Solving, and Customer Centricity &amp; Communication.
              </p>

              {/* Skills */}
              <div className="mt-5 flex flex-wrap gap-2 text-sm">
                <span className="rounded-full border bg-zinc-50 px-3 py-1">SQL</span>
                <span className="rounded-full border bg-zinc-50 px-3 py-1">Dashboards</span>
                <span className="rounded-full border bg-zinc-50 px-3 py-1">Problem-Solving</span>
                <span className="rounded-full border bg-zinc-50 px-3 py-1">Executional Excellence</span>
                <span className="rounded-full border bg-zinc-50 px-3 py-1">Communication</span>
              </div>

              {/* CTAs */}
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href="#playground"
                  className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white shadow pop hover:bg-orange-700"
                >
                  Try the Playground
                </a>
                <a
                  href="#projects"
                  className="rounded-xl border bg-white px-4 py-2 text-sm font-semibold text-zinc-900 pop hover:bg-zinc-50"
                >
                  See Projects
                </a>
              </div>
            </div>
          </div>

          {/* Right side: Random image (Picsum) */}
          <div className="md:col-span-5">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-gradient-to-br from-amber-50 via-emerald-50 to-sky-50 shadow-lg pop glow">
              <img
                src={`https://picsum.photos/800/600?random=${randSig}`}
                alt="Random collage"
                className="absolute inset-0 h-full w-full object-cover mix-blend-multiply"
              />
              <div className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold shadow">
                Brand Safety
              </div>
              <div className="absolute bottom-4 right-4 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold shadow">
                SQL · Playgrounds
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PROJECTS */}
      <section id="projects" className="mx-auto max-w-7xl px-6 py-8">
        <h2 className="mb-6 text-2xl font-bold text-zinc-800">Projects</h2>
        <div className="grid gap-10 md:grid-cols-3">
          <a className="group flex flex-col items-center text-center pop" href="#">
            <div className="flex h-28 w-28 items-center justify-center rounded-full bg-rose-200 text-3xl shadow-lg glow-rose transition group-hover:scale-110">
              🚨
            </div>
            <h3 className="mt-3 text-lg font-semibold text-zinc-900">Safety Escalation Playbook</h3>
            <p className="mt-1 max-w-xs text-sm text-zinc-700">
              Query templates + workflows to surface high-risk cases with clear ownership.
            </p>
          </a>
          <a className="group flex flex-col items-center text-center pop" href="#">
            <div className="flex h-28 w-28 items-center justify-center rounded-full bg-sky-200 text-3xl shadow-lg glow-sky transition group-hover:scale-110">
              📊
            </div>
            <h3 className="mt-3 text-lg font-semibold text-zinc-900">Trust &amp; Safety Dashboards</h3>
            <p className="mt-1 max-w-xs text-sm text-zinc-700">
              Monitoring for overcharge deltas, payment failures → cash, and social signals.
            </p>
          </a>
          <a className="group flex flex-col items-center text-center pop" href="#">
            <div className="flex h-28 w-28 items-center justify-center rounded-full bg-violet-200 text-3xl shadow-lg glow-violet transition group-hover:scale-110">
              🔍
            </div>
            <h3 className="mt-3 text-lg font-semibold text-zinc-900">Fraud &amp; Abuse Detection</h3>
            <p className="mt-1 max-w-xs text-sm text-zinc-700">
              Heuristics for device/IP overlaps, impersonation patterns, and suspicious refunds.
            </p>
          </a>
        </div>
      </section>

      {/* PLAYGROUND */}
      <div className="py-10" id="playground">
        <DuckDBPlayground />
      </div>
    </div>
  );
}
