"use client";
import dynamic from "next/dynamic";
export default dynamic(() => import("./ImessageViewerClient"), {
    ssr: false,
    loading: () => <p>Loading the iMessage viewer…</p>,
});
