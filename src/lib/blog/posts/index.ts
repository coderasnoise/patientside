import type { BlogPost } from "../types";
import { post as sampleChecklist } from "./sample-draft-checklist-format";
import { post as sampleLayout } from "./sample-draft-post-layout";

// Every post, in any order (the site sorts by date). To add a post: create a file next to this one,
// copy the shape of a sample, and add it here. See docs/blog.md.
export const ALL_POSTS: readonly BlogPost[] = [sampleLayout, sampleChecklist];
