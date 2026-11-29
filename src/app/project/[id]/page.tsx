import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getProject, PROJECTS } from "@/content";
import { ProjectSteps } from "@/components/project-detail";

export function generateStaticParams() {
  return PROJECTS.map((p) => ({ id: p.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: getProject(id)?.title ?? "Project" };
}

export default async function ProjectPlayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = getProject(id);
  if (!project) notFound();
  return <ProjectSteps project={project} />;
}
