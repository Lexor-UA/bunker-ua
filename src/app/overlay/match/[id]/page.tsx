import React from 'react';
import { notFound } from 'next/navigation';
import { getJarState } from '@/lib/monobank';
import { getMatchById } from '@/lib/tournament-engine';
import { ObsMatchOverlayClient } from '@/components/ObsMatchOverlayClient';

export const dynamic = 'force-dynamic';

export default async function MatchObsOverlayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const match = getMatchById(id);
  if (!match) {
    notFound();
  }
  const jar = getJarState(5);

  return <ObsMatchOverlayClient initialMatch={match} initialJar={jar} />;
}
