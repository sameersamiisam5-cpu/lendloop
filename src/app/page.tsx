"use client";

import { Authenticated, Unauthenticated } from "convex/react";
import { PublicToolBoard } from "../components/PublicToolBoard";
import { LendLoopApp } from "../components/LendLoopApp";

export default function HomePage() {
  return (
    <>
      <Unauthenticated>
        <PublicToolBoard />
      </Unauthenticated>
      <Authenticated>
        <LendLoopApp />
      </Authenticated>
    </>
  );
}
