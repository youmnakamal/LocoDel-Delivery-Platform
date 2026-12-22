#!/bin/bash
# LocoDel - Team 56: double-click on a Mac (the Mac twin of start.bat).
# Needs Node.js and Docker Desktop. SQL Server runs inside Docker; the website signs in as "sa".
cd "$(dirname "$0")"
PASS='LocoDel@2026'
echo "== LocoDel - Team 56 =="

command -v node >/dev/null 2>&1 || { echo "Node.js is not installed. Get the LTS version from https://nodejs.org and run this again."; read -p "Press Enter to close"; exit 1; }
command -v docker >/dev/null 2>&1 || { echo "Docker Desktop is not installed. Get it from https://www.docker.com/products/docker-desktop"; read -p "Press Enter to close"; exit 1; }

if ! docker info >/dev/null 2>&1; then
  echo "Opening Docker Desktop..."
  open -a Docker
  until docker info >/dev/null 2>&1; do sleep 2; printf "."; done; echo
fi

if docker ps -a --format '{{.Names}}' | grep -qx locodel-sql; then
  docker start locodel-sql >/dev/null
else
  echo "Downloading SQL Server (first time only, about 1.5 GB, a few minutes)..."
  docker run -e "ACCEPT_EULA=Y" -e "MSSQL_SA_PASSWORD=$PASS" -p 1433:1433 --name locodel-sql -d mcr.microsoft.com/mssql/server:2022-latest >/dev/null || { read -p "Could not start SQL Server. Press Enter to close"; exit 1; }
fi

echo "Waiting for SQL Server to be ready..."
for i in $(seq 1 40); do
  docker logs locodel-sql 2>&1 | grep -q "SQL Server is now ready for client connections" && break
  sleep 2
done
sleep 3

if [ ! -d node_modules/@fontsource-variable/bricolage-grotesque ]; then
  echo "Installing packages, this takes a minute the first time..."
  npm install --no-audit --no-fund
fi

export DB_USER=sa DB_PASSWORD="$PASS" DB_SERVER=localhost LOCALDEL_OPEN=1
node app.js
read -p "Press Enter to close"
