NAME = transcendence
DC = docker compose --env-file backend/.env -f docker-compose.yml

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

.PHONY: all build up down clean fclean re status logs