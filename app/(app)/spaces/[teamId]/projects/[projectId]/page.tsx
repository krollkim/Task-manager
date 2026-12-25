import { Suspense } from 'react';
import ProjectPage from '@/components/projects/ProjectPage';

/**
 * /spaces/[teamId]/projects/[projectId][?task=<id>][&view=milestones|board|table] — one project (Stage 4).
 * Next 14: `params` is a plain object. The view reads ?task= / ?view= with useSearchParams, which wants a
 * Suspense boundary above it.
 */
export default function ProjectRoute({ params }: { params: { teamId: string; projectId: string } }) {
  return (
    <Suspense fallback={null}>
      <ProjectPage teamId={params.teamId} projectId={params.projectId} />
    </Suspense>
  );
}
