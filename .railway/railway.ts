// the railway project that serves zunk.dev. this repository is its only source, so the file
// describes the whole project, and a resource left out of it is deleted on apply
import { defineRailway, github, project, service } from "railway/iac";

export default defineRailway(() => {
  const site = service("site", {
    source: github("briar-systems/zunk-site", { branch: "main" }),
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    deploy: {
      // hedge answers /healthz for every host name, the health checker's included
      healthcheckPath: "/healthz",
      healthcheckTimeout: 120,
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 10,
      // the new deployment takes traffic before the old one is stopped, and the old one gets
      // SIGTERM with 30 seconds to drain (hedge.toml drains in 10, then stops within 5)
      overlapSeconds: 15,
      drainingSeconds: 30,
      sleepApplication: false,
    },
    replicas: 1,
    networking: { customDomains: { "zunk.dev": { port: 8080 } } },
    env: { PORT: "8080", LISTEN: "0.0.0.0:8080" },
  });

  return project("zunk-site", { resources: [site] });
});
