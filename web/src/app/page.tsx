import { Home } from "@/features/home";
import { redirect } from "next/navigation";
import { AUTH_LOGIN_PATH } from "@/constants";
import { getAuthSession } from "@/server/auth";

export const dynamic = "force-dynamic";

const HomePage = async () => {
  const session = await getAuthSession();
  if (session.authenticated !== true) redirect(AUTH_LOGIN_PATH);
  return <Home />;
};

export default HomePage;
