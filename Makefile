NAME = transcendence
DC = docker compose --env-file .env -f docker-compose.yml

all: build up

build:
	${DC} build

up:
	${DC} up -d

down:
	${DC} down

clean:
	${DC} down -v

fclean: clean
	${DC} down -v --rmi all --remove-orphans

re: fclean all

status:
	${DC} ps

logs:
	${DC} logs -f

backup:
	${DC} exec -T postgres-backup /scripts/backup.sh

backup-list:
	@ls -lh backups/ 2>/dev/null || echo "Aucune sauvegarde dans backups/"

# Usage : make restore (dernière archive) ou make restore FILE=nom_du_fichier.dump
restore:
	@printf "ATTENTION : la base va être écrasée depuis '$(if $(FILE),$(FILE),latest)'. Taper 'yes' pour confirmer : " && \
	read ans && [ "$$ans" = "yes" ] || { echo "Annulé."; exit 1; }
	${DC} stop backend
	@${DC} exec -T postgres-backup /scripts/restore.sh "$(if $(FILE),$(FILE),latest)"; \
	rc=$$?; \
	${DC} start backend; \
	exit $$rc

.PHONY: all build up down clean fclean re status logs backup backup-list restore
